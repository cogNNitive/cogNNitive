/**
 * scripts/console-export-assets.mjs, part of `export-console.mjs`.
 *
 * Paths, the export error, console asset resolution and the libraries loaded beside it
 * (payload mirror, views lib), plus the path containment check that needs the mirror.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, realpathSync } from 'node:fs'
import { join, relative, resolve, dirname, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'

export const req = createRequire(import.meta.url)

const here = dirname(fileURLToPath(import.meta.url))

export const repoRoot = resolve(here, '..')

const repoConsoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')

const SHELL_FILENAME = 'artifact_shell.html'

export const BUNDLE_FILENAME = 'nn-console.bundle.js'

export const CSS_FILENAME = 'nn-ui.css'

/** A failure the caller can report: `code` is stable, `message` is human-readable. */
export class ConsoleExportError extends Error {
  constructor(message, code = 'CONSOLE_EXPORT_FAILED') {
    super(message)
    this.name = 'ConsoleExportError'
    this.code = code
  }
}

/** The console stylesheet every export inlines (the caller reports it when it is absent). */
export function uiCssPathFor(consoleDir) {
  return join(consoleDir, CSS_FILENAME)
}

/**
 * Where bluepriNNt packages (and their console views) live. In a repo checkout the console
 * dir sits inside the packages folder; an installed set is flat in `~/.agents/console` and
 * the packages are installed beside it in `~/.agents/bluepriNNts`.
 */
export function consolePackagesDir(consoleDir) {
  return (
    process.env.INNFO_BLUEPRINTS_DIR ||
    (consoleDir === repoConsoleDir
      ? dirname(consoleDir)
      : join(homedir(), '.agents', 'bluepriNNts'))
  )
}

// ---- About dialog version data (computed here: the console never goes online) -------------

/** Locale-free, case-insensitive ordering, so the artifact is byte-identical on every machine. */
export function byCodeUnits(a, b) {
  const la = String(a).toLowerCase()
  const lb = String(b).toLowerCase()
  if (la !== lb) return la < lb ? -1 : 1
  return a < b ? -1 : a > b ? 1 : 0
}

/** Console asset folder: `$INNFO_CONSOLE_DIR`, the repo checkout, this script's own folder, then `~/.agents/console`. */
function resolveConsoleDir() {
  return (
    [process.env.INNFO_CONSOLE_DIR, repoConsoleDir, here, join(homedir(), '.agents', 'console')]
      .filter(Boolean)
      .find((dir) => existsSync(join(dir, SHELL_FILENAME))) || repoConsoleDir
  )
}

/** The console payload mirror (single nn-core build shared by every producer). */
export let payloadHelper = null

function loadPayloadHelper(consoleDir) {
  const candidates = process.env.INNFO_CONSOLE_DIR
    ? [join(consoleDir, 'console-payload.generated.cjs')]
    : [
        join(consoleDir, 'console-payload.generated.cjs'),
        join(repoConsoleDir, 'console-payload.generated.cjs'),
      ]
  for (const c of candidates) {
    if (existsSync(c)) {
      try {
        return req(c)
      } catch (err) {
        throw new ConsoleExportError(
          `Error loading console payload mirror from ${c}: ${err.message}`,
          'CONSOLE_ASSETS_NOT_FOUND',
        )
      }
    }
  }
  throw new ConsoleExportError(
    `Console payload mirror not found at ${candidates[0]}.\n` +
      'Build it with "node scripts/build/build-console-payload.mjs" or install console assets.',
    'CONSOLE_ASSETS_NOT_FOUND',
  )
}

/**
 * Resolve the console assets and load the payload mirror. Throws a
 * `ConsoleExportError` with code `CONSOLE_ASSETS_NOT_FOUND` when they are missing;
 * never exits the process.
 */
export async function ensureAssets() {
  const consoleDir = resolveConsoleDir()
  const shellPath = join(consoleDir, SHELL_FILENAME)
  const bundlePath = join(consoleDir, BUNDLE_FILENAME)
  if (!existsSync(shellPath)) {
    throw new ConsoleExportError(
      `Console assets not found: ${shellPath}\n` +
        'Install the console assets (skills-manager install) or set INNFO_CONSOLE_DIR to ' +
        'the folder holding artifact_shell.html and nn-console.bundle.js.',
      'CONSOLE_ASSETS_NOT_FOUND',
    )
  }
  payloadHelper = loadPayloadHelper(consoleDir)
  return { consoleDir, shellPath, bundlePath }
}

export function computeSha256(content) {
  return payloadHelper?.computeSha256
    ? payloadHelper.computeSha256(content)
    : createHash('sha256').update(content, 'utf8').digest('hex')
}

/** The console view library, which must sit next to this script. */
export async function loadViewsLib() {
  const viewsLibUrl = new URL('./console-views.mjs', import.meta.url).href
  try {
    return await import(viewsLibUrl)
  } catch (err) {
    // Only the lib itself being absent is reported here; a missing module imported
    // from inside it (err.url is that module) is a real fault and must surface.
    if (err.code !== 'ERR_MODULE_NOT_FOUND' || err.url !== viewsLibUrl) throw err
    throw new ConsoleExportError(
      `console-views.mjs must sit next to this script (${fileURLToPath(viewsLibUrl)}).`,
      'CONSOLE_ASSETS_NOT_FOUND',
    )
  }
}

/**
 * The views lib, loaded once per process. It also owns `compareCodeUnits`, the single
 * code-unit comparator every list in the exporter and the views lib is ordered with, so
 * the two modules can never drift apart on locale behaviour.
 */
let viewsLibModule = null

export function viewsLibOnce() {
  return (viewsLibModule ??= loadViewsLib())
}

export function frontmatterOf(content) {
  if (payloadHelper?.parseFrontmatter) {
    try {
      return payloadHelper.parseFrontmatter(content)
    } catch {
      // fallback
    }
  }
  const normalized = content.replace(/\r\n/g, '\n')
  const fm = normalized.match(/^---\n([\s\S]*?)\n---/)
  if (!fm) return {}
  const out = {}
  for (const line of fm[1].split('\n')) {
    const m = line.match(/^\s*([a-zA-Z_][a-zA-Z0-9_]*):\s*(.+)$/)
    if (m) out[m[1]] = m[2].replace(/^"|"$/g, '').trim()
  }
  return out
}

/**
 * A domain-relative file path that stays inside `root`, or null: the containment rule of
 * nn-mcp's `resolveArtifactPath` (relative, no escape, never a `*_NN.md` model), plus symlink
 * resolution. Kept local because this script carries no runtime dependency on nn-mcp.
 */
export function insideRoot(root, path) {
  payloadHelper ??= loadPayloadHelper(resolveConsoleDir())
  if (
    typeof path !== 'string' ||
    !path.trim() ||
    isAbsolute(path) ||
    /\{[^}]*\}/.test(path) ||
    payloadHelper.isNNName(path.trim())
  )
    return null
  const abs = resolve(root, path)
  const rel = relative(root, abs)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null
  try {
    const real = realpathSync(abs)
    const realRoot = realpathSync(root)
    const realRel = relative(realRoot, real)
    if (!realRel || realRel.startsWith('..') || isAbsolute(realRel)) return null
    return real
  } catch {
    return null
  }
}
