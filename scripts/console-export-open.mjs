/**
 * scripts/console-export-open.mjs, part of `export-console.mjs`.
 *
 * Opening the written console in a browser, coalesced per console.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { spawn } from 'node:child_process'

/* ── Opening the console ───────────────────────────────────────── */

/** Platform command that opens `file` in the default browser, or null when unsupported. */
export function openCommandFor(platform, file) {
  if (platform === 'win32')
    return { command: 'rundll32', args: ['url.dll,FileProtocolHandler', file] }
  if (platform === 'darwin') return { command: 'open', args: [file] }
  if (platform === 'linux') return { command: 'xdg-open', args: [file] }
  return null
}

/**
 * Name of the marker written beside a console once it was opened in a browser.
 *
 * A regenerated console is rewritten IN PLACE at a stable path, so a tab that is
 * already showing it only needs a reload. Launching the browser again instead
 * adds a second instance of the same document, and a domain console is heavy
 * enough (hundreds of thousands of nodes) that a handful of copies exhausts RAM
 * and makes every renderer burn a core. The marker is what lets `open: true`
 * coalesce instead.
 */
const OPEN_MARKER = '.nn-console-opened.json'

/** Default coalescing window for `open: true`: at most one tab per console per window. */
const DEFAULT_OPEN_COOLDOWN_MINUTES = 30

/**
 * Coalescing window in milliseconds for `open: true`.
 * `INNFO_CONSOLE_OPEN_COOLDOWN_MINUTES=0` disables the coalescing entirely.
 */
export function openCooldownMs(env = process.env) {
  const raw = env.INNFO_CONSOLE_OPEN_COOLDOWN_MINUTES
  if (raw === undefined || raw === '') return DEFAULT_OPEN_COOLDOWN_MINUTES * 60 * 1000
  const minutes = Number(raw)
  if (!Number.isFinite(minutes) || minutes < 0) return DEFAULT_OPEN_COOLDOWN_MINUTES * 60 * 1000
  return minutes * 60 * 1000
}

function openMarkerPath(file) {
  return join(dirname(file), OPEN_MARKER)
}

/** True when this exact console was already opened inside the coalescing window. */
function openedRecently(file, cooldownMs, now) {
  if (cooldownMs <= 0) return false
  try {
    const marker = JSON.parse(readFileSync(openMarkerPath(file), 'utf-8'))
    if (marker.file !== file) return false
    const at = Date.parse(marker.at)
    return Number.isFinite(at) && now >= at && now - at < cooldownMs
  } catch {
    return false
  }
}

function recordOpened(file, now) {
  try {
    writeFileSync(openMarkerPath(file), JSON.stringify({ file, at: new Date(now).toISOString() }))
  } catch {
    // A marker that cannot be written only costs the coalescing: it never fails the export.
  }
}

/** Default launcher: a detached, unref-ed child that never keeps this process alive. */
async function defaultLauncher(command, args) {
  await new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolvePromise()
    })
  })
}

/**
 * Open `file` when `open` is true. Never throws: failures come back as
 * `opened: false` + `openError`. A console already opened inside the coalescing
 * window comes back as `opened: false` + `alreadyOpen: true` instead of costing
 * a second heavyweight tab.
 */
export async function openConsole(
  file,
  { open, launcher, platform, cooldownMs, now = Date.now() },
) {
  if (!open) return { opened: false }
  if (openedRecently(file, cooldownMs ?? openCooldownMs(), now)) {
    return { opened: false, alreadyOpen: true }
  }
  const cmd = openCommandFor(platform, file)
  if (!cmd) {
    return {
      opened: false,
      openError: `Opening a browser is not supported on platform "${platform}".`,
    }
  }
  // Defence in depth: refuse shell-significant characters instead of launching.
  if (platform === 'win32' && /[&^%|<>"]/.test(file)) {
    return {
      opened: false,
      openError: `Refusing to open a path with shell-significant characters: ${file}`,
    }
  }
  try {
    await (launcher ?? defaultLauncher)(cmd.command, cmd.args)
    recordOpened(file, now)
    return { opened: true }
  } catch (err) {
    return { opened: false, openError: String(err?.message ?? err) }
  }
}
