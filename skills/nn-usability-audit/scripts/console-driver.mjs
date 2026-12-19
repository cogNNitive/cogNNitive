#!/usr/bin/env node
/**
 * nn-usability-audit / console-driver
 *
 * The person's hands in a usability audit: drives the REAL console in a real Chromium
 * with Playwright, one batch of actions per call. The browser profile persists between
 * calls (the console keeps its drafts in localStorage), so a batch is one stretch of the
 * person's work and the agent's nn-mcp calls happen between batches.
 *
 *   node console-driver.mjs --profile <dir> --actions <file.json | -> [--url <url> | --url last]
 *        [--shots <dir>] [--downloads <dir>] [--home <dir>] [--headed] [--name <tag>]
 *
 * An action is an object with ONE key:
 *   {"goto": "<url>" | "last"}        {"reload": true}              {"wait": 1500}
 *   {"click": "<css or text=...>"}    {"button": "Mark as done"}    {"fill": ["<sel>", "<value>"]}
 *   {"type": "text"}                  {"press": "Escape"}           {"shot": "name"}
 *   {"eval": "<js expression>"}       {"text": true}                {"expect": "<text on the page>"}
 *   {"clip": "file.txt"}              {"download": "<sel>"}
 * `clip` writes the clipboard to <shots>/<file>; `download` clicks the selector and saves the
 * file the console offers into <downloads>. `button` clicks the last visible button with that
 * exact accessible name (the dialog's, when one is open on top of the page).
 *
 * Playwright is NOT a dependency of this repository. It is resolved when the driver runs
 * (see loadPlaywright); when it cannot be, the driver prints the install recipe.
 * Windows: pass absolute paths with forward slashes or quote them.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const INSTALL_RECIPE = [
  'Playwright is not installed where the driver can see it. Install it OUTSIDE the domaiNN, once:',
  '  npm install --prefix <tools dir> playwright',
  '  PLAYWRIGHT_BROWSERS_PATH=<tools dir>/browsers node <tools dir>/node_modules/playwright/cli.js install chromium',
  'then point the driver at it: set NN_AUDIT_PLAYWRIGHT=<tools dir> (or run the driver from that folder).',
  'Keep the browsers inside <tools dir>: "playwright install" deletes the browsers of OTHER Playwright',
  'versions from a shared cache (the default one, or whatever PLAYWRIGHT_BROWSERS_PATH points at).',
].join('\n')

/**
 * Resolve Playwright from NN_AUDIT_PLAYWRIGHT, the working directory, then this script's
 * folder. `playwright` first, `playwright-core` second.
 * @returns {Promise<{ chromium: object }>}
 */
export async function loadPlaywright({
  env = process.env,
  cwd = process.cwd(),
  bases = [env.NN_AUDIT_PLAYWRIGHT, cwd, path.dirname(fileURLToPath(import.meta.url))],
  importer = (url) => import(url),
} = {}) {
  for (const base of bases.filter(Boolean)) {
    const req = createRequire(path.join(path.resolve(base), 'noop.js'))
    for (const name of ['playwright', 'playwright-core']) {
      let entry
      try {
        entry = req.resolve(name)
      } catch {
        continue
      }
      const mod = await importer(pathToFileURL(entry).href)
      const api = mod.chromium ? mod : mod.default
      if (api && api.chromium) return api
    }
  }
  throw Object.assign(new Error(INSTALL_RECIPE), { code: 'PLAYWRIGHT_NOT_FOUND' })
}

/** @returns {Record<string, any>} */
export function parseArgs(argv) {
  const opts = { headed: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--headed') opts.headed = true
    else if (a.startsWith('--')) opts[a.slice(2)] = argv[++i]
    else throw new Error(`unexpected argument ${a}`)
  }
  if (!opts.profile) throw new Error('--profile <dir> is required (a fresh folder per audit)')
  if (!opts.actions && !opts.url)
    throw new Error('give --actions <file.json | -> and/or --url <url>')
  return opts
}

/**
 * Run a batch of actions against a Playwright page. One result per action, never throws:
 * a failed action is a result with `ok: false` and the batch goes on, so one wrong
 * selector does not hide what happened after it.
 */
export async function runActions(page, actions, io = {}) {
  const {
    shots = '.',
    downloads = '.',
    tag = 'audit',
    lastUrlFile,
    readFile = readFileSync,
    write = writeFileSync,
  } = io
  const results = []
  for (const [i, action] of actions.entries()) {
    const [kind] = Object.keys(action)
    const arg = action[kind]
    const result = { i, action: kind, ok: true }
    try {
      switch (kind) {
        case 'goto':
          await page.goto(arg === 'last' ? String(readFile(lastUrlFile, 'utf8')).trim() : arg)
          break
        case 'reload':
          await page.reload()
          break
        case 'wait':
          await page.waitForTimeout(Number(arg))
          break
        case 'click':
          await page.locator(arg).first().click({ timeout: 5000 })
          break
        case 'button':
          await page.getByRole('button', { name: arg, exact: true }).last().click({ timeout: 5000 })
          break
        case 'fill':
          await page.locator(arg[0]).first().fill(arg[1], { timeout: 5000 })
          break
        case 'type':
          await page.keyboard.type(arg)
          break
        case 'press':
          await page.keyboard.press(arg)
          break
        case 'shot': {
          const file = path.join(shots, `${tag}-${arg}.png`)
          await page.screenshot({ path: file })
          result.file = file
          break
        }
        case 'eval':
          result.value = await page.evaluate(arg)
          break
        case 'text':
          result.value = (await page.locator('body').innerText()).slice(0, 6000)
          break
        case 'expect': {
          const body = await page.locator('body').innerText()
          result.ok = body.includes(arg)
          result.value = result.ok ? 'found' : `missing: ${arg}`
          break
        }
        case 'clip': {
          const text = await page.evaluate('navigator.clipboard.readText()')
          write(path.join(shots, arg), text, 'utf8')
          result.value = `${text.length} chars`
          break
        }
        case 'download': {
          const [download] = await Promise.all([
            page.waitForEvent('download', { timeout: 8000 }),
            page.locator(arg).first().click({ timeout: 5000 }),
          ])
          const file = path.join(downloads, download.suggestedFilename())
          await download.saveAs(file)
          result.file = file
          break
        }
        default:
          result.ok = false
          result.error = `unknown action "${kind}"`
      }
    } catch (err) {
      result.ok = false
      result.error = String(err.message).split('\n')[0]
    }
    results.push(result)
    await page.waitForTimeout(400)
  }
  return results
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const shots = path.resolve(String(opts.shots ?? path.join(opts.profile, '..', 'shots')))
  const downloads = path.resolve(
    String(opts.downloads ?? path.join(opts.profile, '..', 'downloads')),
  )
  mkdirSync(shots, { recursive: true })
  mkdirSync(downloads, { recursive: true })
  const lastUrlFile = path.join(shots, 'last_url.txt')
  const raw =
    opts.actions === '-'
      ? readFileSync(0, 'utf8')
      : opts.actions
        ? readFileSync(String(opts.actions), 'utf8')
        : '[]'
  const actions = JSON.parse(raw)
  const { chromium } = await loadPlaywright()
  const tools = process.env.NN_AUDIT_PLAYWRIGHT
  if (tools && !process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(path.join(tools, 'browsers'))) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(tools, 'browsers')
  }
  const home = opts.home ? path.resolve(String(opts.home)) : undefined
  const context = await chromium.launchPersistentContext(path.resolve(String(opts.profile)), {
    headless: !opts.headed,
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    ...(home ? { env: { ...process.env, HOME: home, USERPROFILE: home } } : {}),
  })
  const consoleErrors = []
  try {
    // A real person on Firefox or Safari has no file picker: the console must offer a download.
    await context.addInitScript(
      'delete window.showSaveFilePicker; delete window.showDirectoryPicker;',
    )
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const page = context.pages()[0] ?? (await context.newPage())
    page.on('dialog', (d) => {
      consoleErrors.push(`[dialog ${d.type()}] ${d.message().slice(0, 200)}`)
      d.accept()
    })
    page.on(
      'console',
      (m) =>
        ['error', 'warning'].includes(m.type()) &&
        consoleErrors.push(`[${m.type()}] ${m.text().slice(0, 300)}`),
    )
    page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`))
    const first = opts.url === 'last' ? readFileSync(lastUrlFile, 'utf8').trim() : opts.url
    if (first) {
      await page.goto(first)
      await page.waitForTimeout(2500)
    }
    const results = await runActions(page, actions, {
      shots,
      downloads,
      tag: String(opts.name ?? 'audit'),
      lastUrlFile,
    })
    writeFileSync(lastUrlFile, page.url(), 'utf8')
    const file = path.join(shots, `${opts.name ?? 'audit'}-final.png`)
    await page.screenshot({ path: file })
    console.log(
      JSON.stringify(
        { url: page.url(), final_shot: file, results, console_errors: consoleErrors.slice(0, 15) },
        null,
        2,
      ),
    )
    if (results.some((r) => !r.ok)) process.exitCode = 2
  } finally {
    await context.close()
  }
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((err) => {
    console.error(
      err.code === 'PLAYWRIGHT_NOT_FOUND' ? err.message : `console-driver: ${err.message}`,
    )
    process.exit(1)
  })
}
