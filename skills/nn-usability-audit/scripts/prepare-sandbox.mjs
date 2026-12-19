#!/usr/bin/env node
/**
 * nn-usability-audit / prepare-sandbox
 *
 * Builds the throwaway environment a usability audit runs in, and never touches the
 * domaiNN it copies:
 *
 *   <out>/domain      a copy of the domaiNN (no .git, no node_modules, no .cache)
 *   <out>/home        an EMPTY directory to use as HOME and USERPROFILE
 *   <out>/profile     an empty browser profile for the Playwright driver
 *   <out>/shots       screenshots
 *   <out>/downloads   files the console saves (the "Copy changes" / save-console route)
 *
 *   node prepare-sandbox.mjs <domaiNN folder> [--out <dir>] [--port 8899]
 *        [--serve-script <path to nn-navigation/scripts/serve-console.mjs>]
 *
 * It prints one JSON object: the paths, the environment to set for every child process
 * and the command that serves the copy's console over loopback HTTP. It does not start
 * the server itself: the audit starts it in the background and stops it at the end.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SKIP = new Set(['node_modules', '.git', '.cache'])

/** True when `child` is `parent` or lives under it (case-insensitive on Windows). */
export function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/**
 * The serve-console script shipped by `nn-navigation`. A skill script does not climb out of
 * its own package, so it is found by name: an explicit path, `NN_SERVE_CONSOLE`, a repository
 * checkout under the current directory, then the installed skill folders.
 * @param {{ explicit?: string, env?: NodeJS.ProcessEnv, cwd?: string, home?: string }} [where]
 * @returns {string | undefined}
 */
export function findServeScript({
  explicit,
  env = process.env,
  cwd = process.cwd(),
  home = homedir(),
} = {}) {
  const tail = path.join('nn-navigation', 'scripts', 'serve-console.mjs')
  const candidates = [
    explicit,
    env.NN_SERVE_CONSOLE,
    path.join(cwd, 'scripts', 'serve-console.mjs'),
    path.join(cwd, 'skills', tail),
    path.join(home, '.agents', 'skills', tail),
    path.join(home, '.claude', 'skills', tail),
  ]
  return candidates.filter(Boolean).find((c) => existsSync(c))
}

/**
 * @param {{ domain?: string, out?: string, port?: number, serveScript?: string, lookup?: object }} options
 * @returns {object} what the audit needs: paths, env and the serve command
 */
export function prepareSandbox({ domain, out, port = 8899, serveScript, lookup }) {
  if (!domain)
    throw new Error('usage: prepare-sandbox.mjs <domaiNN folder> [--out <dir>] [--port <n>]')
  const source = realpathSync(path.resolve(domain))
  if (!existsSync(path.join(source, 'domaiNN_NN.md'))) {
    throw new Error(`${source} is not a domaiNN folder (no domaiNN_NN.md)`)
  }
  const serve = findServeScript({ ...lookup, explicit: serveScript })
  if (!serve)
    throw new Error(
      'serve-console.mjs not found: install nn-navigation or pass --serve-script <path>',
    )
  const target = out ? path.resolve(out) : mkdtempSync(path.join(tmpdir(), 'nn-usability-audit-'))
  if (isInside(source, target) || isInside(target, source)) {
    throw new Error(
      `the audit folder ${target} and the domaiNN ${source} must not contain each other`,
    )
  }
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`the audit folder ${target} is not empty`)
  }
  const dirs = Object.fromEntries(
    ['domain', 'home', 'profile', 'shots', 'downloads'].map((name) => [
      name,
      path.join(target, name),
    ]),
  )
  for (const name of ['home', 'profile', 'shots', 'downloads'])
    mkdirSync(dirs[name], { recursive: true })
  cpSync(source, dirs.domain, {
    recursive: true,
    filter: (src) => !SKIP.has(path.basename(src)),
  })
  return {
    source,
    out: target,
    ...dirs,
    port,
    env: { HOME: dirs.home, USERPROFILE: dirs.home },
    serve: {
      script: serve,
      args: [dirs.domain, '--port', String(port)],
      url: `http://127.0.0.1:${port}/domaiNN_console.html`,
    },
  }
}

function parseArgs(argv) {
  /** @type {{ domain?: string, out?: string, port: number, serveScript?: string }} */
  const opts = { port: 8899 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--out') opts.out = argv[++i]
    else if (a === '--port') opts.port = Number(argv[++i])
    else if (a === '--serve-script') opts.serveScript = argv[++i]
    else if (!opts.domain) opts.domain = a
    else throw new Error(`unexpected argument ${a}`)
  }
  if (!Number.isInteger(opts.port) || opts.port < 0)
    throw new Error('--port must be a non-negative integer')
  return opts
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(prepareSandbox(parseArgs(process.argv.slice(2))), null, 2))
  } catch (err) {
    console.error(`prepare-sandbox: ${err.message}`)
    process.exit(1)
  }
}
