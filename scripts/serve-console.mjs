#!/usr/bin/env node
/**
 * scripts/serve-console.mjs
 *
 * Serves one domaiNN folder over loopback HTTP so a console deep link can be handed
 * over as a normal clickable `http://127.0.0.1:<port>/domaiNN_console.html#…` URL.
 *
 * Why: the console itself is one offline file (`file:///…/domaiNN_console.html`), but
 * T3 Code treats a `file:` markdown link as a file chip and drops its `#…` fragment;
 * the console then opens its home page instead of the unit. An `http:` URL is not
 * intercepted that way, reaches the browser with the fragment intact, and the
 * self-contained console renders the deep-linked unit exactly the same. `file:///` in
 * a fenced code block remains the copy-paste fallback (see `skills/nn-navigation`).
 *
 *   node scripts/serve-console.mjs <domaiNN folder> [--port <n>] [--host 127.0.0.1]
 *
 * The default port (`8899`) is fixed on purpose so a link handed over in one chat turn
 * still resolves in the next one. The server binds loopback only and serves read-only:
 * it never writes the folder, never exposes a directory listing, and answers 404 for
 * anything outside it.
 */
import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const DEFAULT_PORT = 8899
export const DEFAULT_HOST = '127.0.0.1'
export const CONSOLE_FILE = 'domaiNN_console.html'

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost'])

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
}

/**
 * Parse the CLI arguments: a folder plus optional `--port` and `--host`.
 *
 * @param {string[]} argv
 * @param {{ cwd?: string }} [options]
 * @returns {{ domain: string, port: number, host: string }}
 */
export function parseArgs(argv, options = {}) {
  const { cwd = process.cwd() } = options
  let domain
  let port = DEFAULT_PORT
  let host = DEFAULT_HOST
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--port' || arg === '-p') {
      const value = argv[++i]
      if (value === undefined || !/^\d+$/.test(value) || Number(value) > 65535) {
        throw new Error(`invalid --port: expected 0..65535, got ${value ?? '(none)'}`)
      }
      port = Number(value)
      continue
    }
    if (arg === '--host') {
      const value = argv[++i]
      if (!value || !LOOPBACK.has(value)) {
        throw new Error(
          `refusing --host ${value ?? '(none)'}: the console server binds loopback (${DEFAULT_HOST}) only`,
        )
      }
      host = value
      continue
    }
    if (arg.startsWith('-')) throw new Error(`unknown option ${arg}`)
    if (domain !== undefined) throw new Error(`unexpected extra argument ${arg}`)
    domain = arg
  }
  if (!domain)
    throw new Error('usage: serve-console.mjs <domaiNN folder> [--port <n>] [--host 127.0.0.1]')
  // Kept verbatim: `serveConsole` resolves it against the cwd.
  return { domain, port, host }
}

/**
 * Compose a deep link on the server's own origin. The fragment is appended verbatim; it
 * is the deep-link hash (`#navigator&focus=…`) owned by `skills/nn-navigation`.
 *
 * @param {string} origin e.g. `http://127.0.0.1:8899/`
 * @param {string} hash `#navigator&…` (may be empty)
 * @returns {string}
 */
export function deepLinkUrl(origin, hash = '') {
  return `${origin}${CONSOLE_FILE}${hash}`
}

/**
 * Resolve one URL path against the served folder, refusing traversal and directories.
 *
 * @param {string} root
 * @param {string} pathname
 * @returns {string | null}
 */
function resolveFile(root, pathname) {
  if (pathname.includes('\0')) return null
  let rel
  try {
    rel = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const name = rel === '/' ? CONSOLE_FILE : rel.replace(/^\/+/, '')
  if (name.split(/[\\/]/).includes('..')) return null
  const file = path.resolve(root, name)
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep
  if (file !== root && !file.startsWith(rootWithSep)) return null
  try {
    const st = statSync(file)
    if (!st.isFile()) return null
    return file
  } catch {
    return null
  }
}

/**
 * Serve one domaiNN folder over loopback HTTP until `close()`.
 *
 * @param {string} domain folder holding `domaiNN_console.html`
 * @param {{ port?: number, host?: string }} [options]
 * @returns {Promise<{ url: string, port: number, host: string, consoleFile: string, close: () => Promise<void> }>}
 */
export async function serveConsole(domain, options = {}) {
  const root = path.resolve(domain)
  const consoleFile = path.join(root, CONSOLE_FILE)
  if (!existsSync(consoleFile)) {
    throw new Error(
      `no ${CONSOLE_FILE} in ${root}: regenerate the console first (nn-mcp regenerate_console)`,
    )
  }
  const port = options.port ?? DEFAULT_PORT
  const host = options.host ?? DEFAULT_HOST
  if (!LOOPBACK.has(host))
    throw new Error(
      `refusing host ${host}: the console server binds loopback (${DEFAULT_HOST}) only`,
    )

  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' }).end()
      return
    }
    let pathname = '/'
    try {
      pathname = new URL(request.url || '/', 'http://127.0.0.1').pathname
    } catch {
      response.writeHead(400).end()
      return
    }
    const file = resolveFile(root, pathname)
    if (!file) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found')
      return
    }
    const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
    response.writeHead(200, {
      'content-type': type,
      // Always fresh: the console is regenerated on disk after every applied change and a
      // reload must not be served a stale copy.
      'cache-control': 'no-store',
    })
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(file).pipe(response)
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve(undefined))
  })
  const address = server.address()
  const boundPort = typeof address === 'object' && address ? address.port : port
  const url = `http://${host === '::1' ? '[::1]' : host}:${boundPort}/`
  return {
    url,
    port: boundPort,
    host,
    consoleFile,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

export async function main(argv = process.argv.slice(2)) {
  let args
  try {
    args = parseArgs(argv)
  } catch (error) {
    console.error(`serve-console: ${error.message}`)
    process.exitCode = 1
    return
  }
  try {
    const srv = await serveConsole(args.domain, { port: args.port, host: args.host })
    console.log(`serving ${args.domain}`)
    console.log(`console: ${srv.url}${CONSOLE_FILE}`)
    console.log('press Ctrl+C to stop')
    const stop = () => {
      srv.close().then(() => process.exit(0))
    }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  } catch (error) {
    console.error(`serve-console: ${error.message}`)
    process.exitCode = 1
  }
}

/**
 * True when this module is the one Node was started on. `argv[1]` keeps a symlink as typed
 * (`~/.claude/skills/nn-navigation` is one), while `import.meta.url` is already the real
 * path, so the two are compared after resolving the link.
 */
function isMainModule() {
  if (!process.argv[1]) return false
  try {
    return (
      realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
    )
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  }
}

if (isMainModule()) {
  await main()
}
