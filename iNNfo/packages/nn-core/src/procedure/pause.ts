import { unitOf, type LoggedChange } from '../changelog/index.js'
import type { RunPause } from './types.js'

/**
 * Who paused a run, when and why, from the change log: the latest applied change that moved the
 * run header's `status` to `paused`, unless a later one moved it away again (a resume or a close).
 * The reason is the `notes` that change carried. Null when the run is not paused.
 *
 * Pure: the caller passes the log's changes (`ChangeLog.all`) in canonical order.
 */
export function runPauseOf(changes: readonly LoggedChange[], runId: string): RunPause | null {
  const unit = `${runId}@${runId}&status`
  let pause: RunPause | null = null
  for (const change of changes) {
    if (!change.applied || unitOf(change) !== unit) continue
    if (change.to === 'paused') {
      const reason = change.notes?.trim()
      pause = {
        by: change.author ?? 'unknown',
        at: change.appliedAt ?? '',
        ...(reason ? { reason } : {}),
      }
    } else pause = null
  }
  return pause
}
