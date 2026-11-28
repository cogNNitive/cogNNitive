import { describe, expect, it } from 'vitest'
import { CRASH_GRACE_MS, MAX_STEP_TIMEOUT_MS, crashProbe } from './crash.js'

describe('crashProbe on this host', () => {
  const claimedAt = '2026-11-28T10:00:00.000Z'
  const claimed = Date.parse(claimedAt)
  const row = {
    status: 'active' as const,
    attempt: 1,
    inputs: {},
    holder: '4242@this-host',
    timeoutMs: 1_000,
    claimedAt,
  }
  const alive = () => true

  it('a live holder inside the longest step window is not crashed', () => {
    expect(crashProbe(row, { now: claimed + 120_000, host: 'this-host', alive })).toBe(false)
  })

  it('a live holder past the longest step window is a recycled pid, so crashed', () => {
    const now = claimed + MAX_STEP_TIMEOUT_MS + CRASH_GRACE_MS + 1
    expect(crashProbe(row, { now, host: 'this-host', alive })).toBe(true)
  })

  it('a dead holder is crashed at once', () => {
    expect(crashProbe(row, { now: claimed, host: 'this-host', alive: () => false })).toBe(true)
  })
})
