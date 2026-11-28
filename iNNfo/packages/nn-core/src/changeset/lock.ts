import { randomUUID } from 'node:crypto'
import { writeFile, readFile, unlink, mkdir, link, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { LockHandle, LockPayload } from './types.js'

/**
 * Acquires a single-writer filesystem lock at `<rootDir>/changes/.lock`.
 * If an active lock exists, throws CONCURRENT_APPLY_ACTIVE.
 * If the holder is gone, or the payload cannot name it, the lock is broken and re-acquired.
 *
 * Two rules make the file an actual gate, and both were missing until 2026-11-21:
 *
 * - The payload carries a `nonce` and `release` unlinks only when the file still carries it.
 *   Unlinking by path lets a holder that lost the lock while still running delete its
 *   successor's file, and a third writer then walks in on a changeset nobody is serializing.
 * - A holder that is alive is never broken for age alone inside `timeoutMs * ORPHAN_MULTIPLIER`,
 *   because an apply can legitimately outlive the stale window on a large changeset. Past that
 *   multiple the pid belongs to another process, and the lock is orphaned.
 *
 * Two more close the races between concurrent acquirers (2026-11-28):
 *
 * - The lock file never exists empty or half-written. The payload is written to a unique temp
 *   file and published with `link(temp, .lock)`, which fails with EEXIST while the lock is held.
 *   An unreadable file is therefore foreign or torn, and it is only broken once it is older than
 *   `UNREADABLE_GRACE_MS`, so a peer still writing through a non-link fallback is never robbed.
 * - A stale lock is broken under an exclusive `.lock.break` token by renaming it to a unique tombstone and
 *   discarding it only when the tombstone still holds the exact payload judged stale. When it
 *   does not, a peer published a fresh lock in between, and the tombstone is linked back.
 */

/** How old an unreadable lock file must be before it counts as a torn write and not a live one. */
const UNREADABLE_GRACE_MS = 2000

/** How old a breaker's `.lock.break` token must be before it is read as left by a dead breaker. */
const BREAK_TOKEN_STALE_MS = 10000

/**
 * How long past `timeoutMs` a lock held by a live process is still honoured before it is read
 * as a reused pid rather than a long apply.
 */
const ORPHAN_MULTIPLIER = 10

/** Liveness probe: `kill(pid, 0)` checks existence without signalling; EPERM means it exists. */
const holderAlive = (pid: unknown): boolean => {
  if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return (err as { code?: string })?.code === 'EPERM'
  }
}

/**
 * Releases the lock we acquired, and only that one. Comparing the nonce before unlinking is
 * what stops a stolen lock from cascading: without it, the robbed holder deletes its
 * successor's file and a third writer enters.
 */
const releaseOwned = (lockPath: string, nonce: string): (() => Promise<void>) => {
  let released = false
  return async () => {
    if (released) return
    released = true
    try {
      const current = JSON.parse(await readFile(lockPath, 'utf8')) as { nonce?: unknown }
      if (current?.nonce !== nonce) return
    } catch {
      return
    }
    await unlink(lockPath).catch(() => undefined)
  }
}

type StoredLock =
  | { kind: 'ok'; value: Record<string, unknown>; raw: string }
  | { kind: 'missing' }
  | { kind: 'unreadable'; raw: string | null; ageMs: number }

const errCode = (err: unknown): string | undefined => (err as { code?: string })?.code

const readStored = async (lockPath: string): Promise<StoredLock> => {
  let raw: string | null = null
  try {
    raw = await readFile(lockPath, 'utf8')
    const parsed = JSON.parse(raw) as unknown
    return parsed !== null && typeof parsed === 'object'
      ? { kind: 'ok', value: parsed as Record<string, unknown>, raw }
      : { kind: 'ok', value: {}, raw }
  } catch (err: unknown) {
    if (errCode(err) === 'ENOENT') return { kind: 'missing' }
    try {
      return { kind: 'unreadable', raw, ageMs: Date.now() - (await stat(lockPath)).mtimeMs }
    } catch (statErr: unknown) {
      // Vanished between the read and the stat, or cannot be inspected: never break it blind.
      return errCode(statErr) === 'ENOENT'
        ? { kind: 'missing' }
        : { kind: 'unreadable', raw, ageMs: 0 }
    }
  }
}

/**
 * Breaks the lock judged stale, and only that one: `observedRaw` is the exact text it held when
 * it was judged. Breakers are serialized by an exclusive `.lock.break` token: only its holder
 * moves the lock, so a lock cannot change between the holder's check and its rename except by
 * its own (dead or orphaned) owner. The rename to a unique tombstone plus the re-read is the
 * check that the file moved is still the payload judged stale; anything else is linked back.
 * Returns whether this caller discarded it.
 */
const breakStale = async (lockPath: string, observedRaw: string | null): Promise<boolean> => {
  if (observedRaw === null) return false
  const tokenPath = `${lockPath}.break`
  const token = randomUUID()
  try {
    await writeFile(tokenPath, token, { flag: 'wx' })
  } catch (err: unknown) {
    if (errCode(err) !== 'EEXIST') return false
    // A breaker takes milliseconds; a token this old was left by one that died.
    const tokenAge = await stat(tokenPath).then(
      (st) => Date.now() - st.mtimeMs,
      () => 0,
    )
    if (tokenAge > BREAK_TOKEN_STALE_MS) await unlink(tokenPath).catch(() => undefined)
    return false
  }
  try {
    const now = await readFile(lockPath, 'utf8').catch(() => null)
    if (now !== observedRaw) return false // a peer broke and replaced it since we looked
    const tombstone = `${lockPath}.${token}.stale`
    try {
      await rename(lockPath, tombstone)
    } catch {
      return false // vanished or busy
    }
    const moved = await readFile(tombstone, 'utf8').catch(() => null)
    if (moved !== observedRaw) {
      // Not the payload judged stale: put it back unless the path is taken again.
      await link(tombstone, lockPath).catch(() => undefined)
      await unlink(tombstone).catch(() => undefined)
      return false
    }
    await unlink(tombstone).catch(() => undefined)
    return true
  } finally {
    const held = await readFile(tokenPath, 'utf8').catch(() => null)
    if (held === token) await unlink(tokenPath).catch(() => undefined)
  }
}

const busy = (lockPath: string): Error => {
  const err = new Error(
    `CONCURRENT_APPLY_ACTIVE: Changeset apply lock is currently held at ${lockPath}`,
  )
  ;(err as { code?: string }).code = 'CONCURRENT_APPLY_ACTIVE'
  return err
}

function warn(message: string): void {
  console.warn(`[ChangesetLock] ${message}`)
}

/**
 * @param rootDir repo/domain root; the lock lives in `<rootDir>/changes/.lock`
 * @param changesetName recorded in the payload, for the human reading a stuck lock
 * @param timeoutMs the stale window; unchanged for callers that pass one
 */
export async function acquireLock(
  rootDir: string,
  changesetName: string,
  timeoutMs: number = 60000,
): Promise<LockHandle> {
  const lockDir = join(rootDir, 'changes')
  await mkdir(lockDir, { recursive: true })
  const lockPath = join(lockDir, '.lock')

  const nonce = randomUUID()
  const payload: LockPayload = {
    pid: process.pid,
    timestamp: Date.now(),
    changeset: changesetName,
    nonce,
  }
  const payloadStr = JSON.stringify(payload)
  const handle = (): LockHandle => ({ lockPath, payload, release: releaseOwned(lockPath, nonce) })

  const tempPath = `${lockPath}.${nonce}.tmp`
  const tryCreate = async (): Promise<boolean> => {
    await writeFile(tempPath, payloadStr, { flag: 'wx' })
    try {
      await link(tempPath, lockPath)
      return true
    } catch (err: unknown) {
      if (errCode(err) === 'EEXIST') return false
      if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV'].includes(errCode(err) ?? '')) {
        throw err
      }
      // No hard links on this filesystem: exclusive create. Its empty-file window is covered by
      // UNREADABLE_GRACE_MS on the reading side.
      try {
        await writeFile(lockPath, payloadStr, { flag: 'wx' })
        return true
      } catch (wxErr: unknown) {
        if (errCode(wxErr) === 'EEXIST') return false
        throw wxErr
      }
    } finally {
      await unlink(tempPath).catch(() => undefined)
    }
  }

  if (await tryCreate()) return handle()

  let stored = await readStored(lockPath)
  if (stored.kind === 'missing') {
    // The holder released between `tryCreate` and the read: try once more, then look again
    // rather than unlinking blind, because a peer may have won the race.
    if (await tryCreate()) return handle()
    stored = await readStored(lockPath)
  }
  if (stored.kind === 'missing') throw busy(lockPath)

  const value = stored.kind === 'ok' ? stored.value : null
  const age =
    stored.kind === 'unreadable'
      ? stored.ageMs
      : value && typeof value.timestamp === 'number'
        ? Date.now() - value.timestamp
        : Number.POSITIVE_INFINITY
  const alive = value !== null && holderAlive(value.pid)
  const breakable =
    stored.kind === 'unreadable'
      ? age > UNREADABLE_GRACE_MS // torn write, unless a peer is still writing it
      : typeof value!.timestamp !== 'number' || // parseable but nameless: cannot be reasoned about
        !alive || // the holder is gone
        age > timeoutMs * ORPHAN_MULTIPLIER // the pid belongs to another process now
  if (breakable) {
    warn(
      alive
        ? `Breaking orphaned lock at ${lockPath} held by pid ${String(value?.pid)} for changeset ${String(value?.changeset)} (age: ${Math.round(age)}ms)`
        : `Breaking lock at ${lockPath} whose holder is gone (pid ${String(value?.pid)}, age: ${Math.round(age)}ms)`,
    )
    await breakStale(lockPath, stored.raw)
    if (await tryCreate()) return handle()
  }

  throw busy(lockPath)
}

export async function releaseLock(handle: LockHandle): Promise<void> {
  await handle.release()
}
