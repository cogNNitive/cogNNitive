import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { consoleOutputPath } from '@cognnitive/nn-core'
import { resolveConsoleModulePath } from '@cognnitive/nn-core/engine/console-regeneration'
import type { RegenerateOptions } from '@cognnitive/nn-core/engine/console-regeneration'

/**
 * Background regeneration of the domain console.
 *
 * Writing the whole-domain console costs seconds on a small domaiNN and minutes on one with
 * sources (90-240 s measured on a 1.7 GB domaiNN, almost all of it re-parsing the CSV sources
 * that citations point at). A procedure run writes once per step, so doing it before the reply
 * made a 20-step run unusable. Instead the writer that changed the run only RECORDS that the
 * console is behind and makes sure a detached worker is on it:
 *
 *   `<root>/.cognnitive/console-refresh/request.json`  what the console must cover:
 *       `{ token, runs: { <run>: <seq> } }`, the token strictly increasing.
 *   `<root>/.cognnitive/console-refresh/done.json`     what the last regeneration covered:
 *       the request token and runs it started from, and `written` | `unchanged` | `failed`.
 *   `<root>/.cognnitive/console-refresh/lock`          the live worker, `{ pid, at }`.
 *
 * The worker takes the lock, waits a short debounce so a burst of records becomes one export,
 * regenerates from the request it read BEFORE exporting (so the console is at least that
 * fresh), writes `done.json`, and goes again while a newer request is pending. Two workers
 * never write the console at once: the lock is created exclusively and a dead holder (pid gone
 * or older than an hour) is replaced. A failure lands in `done.json` and is reported by the
 * next read as `console_warning`; it never fails the record that asked for the refresh.
 */

const STATE_DIR = join('.cognnitive', 'console-refresh')
/** A burst of runner calls inside this window becomes one export. */
const DEFAULT_DEBOUNCE_MS = 300
/** The most runs a request remembers; the oldest are forgotten first. */
const MAX_RUNS = 100

export const DEBOUNCE_ENV = 'INNFO_CONSOLE_REFRESH_DEBOUNCE_MS'
/**
 * `off` disables the background refresh: nothing is requested and no worker is spawned. The
 * test suites set it, as they do `INNFO_CONSOLE_NO_OPEN`, so that no test leaves a detached
 * process exporting into a temp folder it is about to delete.
 */
export const REFRESH_ENV = 'INNFO_CONSOLE_REFRESH'

interface RefreshRequestFile {
  token: number
  runs: Record<string, number>
}

interface RefreshDoneFile {
  token: number
  runs: Record<string, number>
  status: 'written' | 'unchanged' | 'failed'
  error?: string
  at: string
}

export interface RefreshRequest {
  /** True when a worker is (or will be) regenerating the console; false when it could not start. */
  regenerating: boolean
  warning?: string
}

export interface RefreshFreshness {
  /** The console on disk was written from a state at or after this run's `seq`. */
  fresh: boolean
  /** The last regeneration that covered this `seq` failed, or none could be started. */
  warning?: string
}

const retryHint = (error: string): string =>
  `The domain console could not be regenerated (${error}); console_url may open a stale state. Call regenerate_console to retry once the cause is fixed.`

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf-8')) as T
  } catch {
    return null
  }
}

/** Windows holds a file briefly while a reader or scanner has it open: rename retries a little. */
const RENAME_RETRIES = 6
const TRANSIENT_RENAME = new Set(['EPERM', 'EBUSY', 'EACCES'])

function renameWithRetry(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (attempt >= RENAME_RETRIES || !code || !TRANSIENT_RENAME.has(code)) throw err
      // Synchronous on purpose: this runs inside sync callers and the wait is tens of ms.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * (attempt + 1))
    }
  }
}

function writeJson(dir: string, name: string, value: unknown): void {
  const tmp = join(dir, `${name}.${process.pid}.tmp`)
  writeFileSync(tmp, JSON.stringify(value), 'utf-8')
  renameWithRetry(tmp, join(dir, name))
}

/** Whether `lock` names a worker that is still running. */
function lockIsLive(lock: { pid?: number; at?: number } | null): boolean {
  if (!lock || typeof lock.pid !== 'number') return false
  if (typeof lock.at !== 'number' || Date.now() - lock.at > 3_600_000) return false
  try {
    process.kill(lock.pid, 0)
    return true
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * The worker, run by `node --input-type=module -e`. It is a string so it survives bundling and
 * needs nothing from this package: only the console writer it is handed. argv: a placeholder,
 * writer module, domain root, debounce in ms. The placeholder matters: export-console.mjs runs
 * its CLI when `process.argv[1]` is its own path, which would happen if the module came first.
 */
const WORKER = `
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [modulePath, root, debounceArg] = process.argv.slice(2)
const debounce = Number(debounceArg)
const dir = join(root, '.cognnitive', 'console-refresh')
const read = (name) => { try { return JSON.parse(readFileSync(join(dir, name), 'utf8')) } catch { return null } }
const write = async (name, value) => {
  const tmp = join(dir, name + '.' + process.pid + '.tmp')
  writeFileSync(tmp, JSON.stringify(value))
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(tmp, join(dir, name))
      return
    } catch (err) {
      if (attempt >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err
      await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)))
    }
  }
}
const live = (lock) => {
  if (!lock || typeof lock.pid !== 'number' || Date.now() - lock.at > 3600000) return false
  try { process.kill(lock.pid, 0); return true } catch (err) { return err.code === 'EPERM' }
}
const acquire = () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(join(dir, 'lock'), JSON.stringify({ pid: process.pid, at: Date.now() }), { flag: 'wx' })
      return true
    } catch (err) {
      if (err.code !== 'EEXIST' || live(read('lock'))) return false
      rmSync(join(dir, 'lock'), { force: true })
    }
  }
  return false
}
const pending = () => {
  const request = read('request.json')
  const done = read('done.json')
  return request && (!done || done.token < request.token) ? request : null
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let writeConsole
let loadError = null
try {
  ;({ writeConsole } = await import(pathToFileURL(modulePath).href))
} catch (err) {
  loadError = 'the console writer could not be loaded: ' + String((err && err.message) || err)
}
while (pending() && acquire()) {
  try {
    for (;;) {
      await sleep(debounce)
      const request = pending()
      if (!request) break
      let outcome
      try {
        if (loadError) throw new Error(loadError)
        const result = await writeConsole({ rootDir: root, scope: 'domain', open: false, log: () => {} })
        outcome = result.status === 'error'
          ? { status: 'failed', error: result.error || 'the console writer refused to write the console' }
          : { status: result.status }
      } catch (err) {
        outcome = { status: 'failed', error: String((err && err.message) || err) }
      }
      await write('done.json', { ...outcome, token: request.token, runs: request.runs, at: new Date().toISOString() })
    }
  } finally {
    rmSync(join(dir, 'lock'), { force: true })
  }
}
`

export interface RefreshOptions extends Pick<RegenerateOptions, 'env' | 'home' | 'devRoot'> {}

/**
 * Record that the console must be regenerated (covering `run` at `seq` when given, as a procedure
 * step does; an apply covers no run), and make sure a worker is on it.
 * Returns at once: the regeneration is never awaited. Never throws; when the console cannot be
 * regenerated at all (no console assets, no writable state folder) it says so as `warning`.
 */
export function requestConsoleRefresh(
  root: string,
  covers?: { run: string; seq: number },
  opts: RefreshOptions & { debounceMs?: number } = {},
): RefreshRequest {
  const env = opts.env ?? process.env
  if (env[REFRESH_ENV] === 'off') return { regenerating: false }
  const dir = join(root, STATE_DIR)
  try {
    const modulePath = resolveConsoleModulePath({ env, home: opts.home, devRoot: opts.devRoot })
    if (!modulePath) {
      return {
        regenerating: false,
        warning: retryHint(
          'Console assets not found: no export-console.mjs in INNFO_CONSOLE_DIR, ~/.agents/console or the cogNNitive dev checkout',
        ),
      }
    }
    mkdirSync(dir, { recursive: true })
    const previous = readJson<RefreshRequestFile>(join(dir, 'request.json'))
    const runs = { ...(previous?.runs ?? {}), ...(covers ? { [covers.run]: covers.seq } : {}) }
    for (const old of Object.keys(runs).slice(0, Math.max(0, Object.keys(runs).length - MAX_RUNS)))
      delete runs[old]
    writeJson(dir, 'request.json', {
      token: Math.max(Date.now(), (previous?.token ?? 0) + 1),
      runs,
    } satisfies RefreshRequestFile)
    if (lockIsLive(readJson(join(dir, 'lock')))) return { regenerating: true }
    const debounce = opts.debounceMs ?? (Number(env[DEBOUNCE_ENV]) || DEFAULT_DEBOUNCE_MS)
    const child = spawn(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        WORKER,
        'console-refresh-worker',
        modulePath,
        root,
        String(debounce),
      ],
      { detached: true, stdio: 'ignore', windowsHide: true, env },
    )
    child.on('error', (err) => {
      try {
        const request = readJson<RefreshRequestFile>(join(dir, 'request.json'))
        writeJson(dir, 'done.json', {
          token: request?.token ?? Date.now(),
          runs: request?.runs ?? {},
          status: 'failed',
          error: `the background worker could not start: ${err.message}`,
          at: new Date().toISOString(),
        } satisfies RefreshDoneFile)
      } catch {
        /* the next regenerate_console call reports the real cause */
      }
    })
    child.unref()
    return { regenerating: true }
  } catch (err) {
    return { regenerating: false, warning: retryHint(String((err as Error)?.message ?? err)) }
  }
}

/** Whether the console on disk covers `run` at `seq`, and why not when its regeneration failed. */
export function consoleFreshness(root: string, run: string, seq: number): RefreshFreshness {
  const done = readJson<RefreshDoneFile>(join(root, STATE_DIR, 'done.json'))
  const covered = (done?.runs?.[run] ?? -1) >= seq
  if (!done || !covered) return { fresh: false }
  if (done.status === 'failed') {
    return { fresh: false, warning: retryHint(done.error ?? 'unknown error') }
  }
  return { fresh: true }
}

/**
 * The recorded failure of the last background regeneration, while it still describes the
 * console on disk: `done.json` says `failed` and the domain console file is older than that
 * failure. A later successful regeneration (the worker's, or a synchronous one) rewrites the
 * console file or `done.json`, which clears the warning without any extra state.
 */
export function refreshFailureWarning(root: string): string | undefined {
  const done = readJson<RefreshDoneFile>(join(root, STATE_DIR, 'done.json'))
  if (!done || done.status !== 'failed') return undefined
  const failedAt = Date.parse(done.at)
  let consoleAt = -Infinity
  try {
    consoleAt = statSync(join(root, consoleOutputPath('domain'))).mtimeMs
  } catch {
    /* no console file yet: the failure still stands */
  }
  if (Number.isFinite(failedAt) && consoleAt >= failedAt) return undefined
  return retryHint(done.error ?? 'unknown error')
}

/** Whether a background worker holds the lock right now. Read it BEFORE a synchronous regeneration. */
export function workerIsLive(root: string): boolean {
  return lockIsLive(readJson(join(root, STATE_DIR, 'lock')))
}

/**
 * A synchronous regeneration just ran while the background worker may have been mid-export: the
 * worker could finish an export that started from an older state and overwrite this one. Record
 * a run-less request so its last export covers the change that caused the synchronous
 * regeneration. `lockWasLive` is `workerIsLive(root)` read before the regeneration: a worker
 * that finished its older export and released the lock in between is gone by now, yet its
 * export is what sits on disk. A no-op when no worker was live before or is live after.
 */
export function noteSynchronousRegeneration(
  root: string,
  opts: RefreshOptions = {},
  lockWasLive = false,
): void {
  const env = opts.env ?? process.env
  if (env[REFRESH_ENV] === 'off') return
  if (!lockWasLive && !workerIsLive(root)) return
  requestConsoleRefresh(root, undefined, opts)
}

/**
 * A synchronous regeneration succeeded (`written` or `unchanged`): a failure the worker recorded
 * earlier no longer describes the console. `written` already clears the warning by rewriting the
 * console file; `unchanged` rewrites nothing, so `done.json` takes that outcome (token and runs
 * kept, fresh `at`) and the warning goes away. Never throws; any other status leaves it be.
 */
export function settleRecordedFailure(root: string, status: string | undefined): void {
  if (status !== 'written' && status !== 'unchanged') return
  const dir = join(root, STATE_DIR)
  try {
    const done = readJson<RefreshDoneFile>(join(dir, 'done.json'))
    if (!done || done.status !== 'failed') return
    const { error: _error, ...rest } = done
    writeJson(dir, 'done.json', { ...rest, status, at: new Date().toISOString() })
  } catch {
    /* the warning simply stays until the next regeneration */
  }
}
