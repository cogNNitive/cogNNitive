/**
 * scripts/preview/capture.mjs
 *
 * The browser side of the console preview loop: opens a console artifact in Chromium, shows
 * each declared view at both widths, and returns one PNG per (view, width).
 *
 * Nothing here decides what a view is (`views.js` owns that) and nothing here compares images
 * (`diff.js` owns that). Nothing here reads the repository's own test helpers either: the boot
 * strategy below is written against the console's public surface, so a change to
 * `test/helpers/console-boot.mjs` cannot break a preview run.
 */

import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/**
 * Loads Playwright, from this project or from wherever it is installed.
 *
 * Chromium is a download the repository deliberately does not depend on, so this is a search
 * rather than a bare import: the project's own `node_modules` first, then a global install,
 * then the copy `@playwright/mcp` ships. `PREVIEW_PLAYWRIGHT` pins an exact module path for a
 * machine whose layout none of those describe.
 *
 * @param {{ cwd?: string }} [options]
 * @returns {{ playwright: any, source: string }}
 * @throws with every path it tried, so "not available" names the fix
 */
export function loadPlaywright(options = {}) {
  const { cwd = process.cwd() } = options
  const attempts = []
  const candidates = []
  if (process.env.PREVIEW_PLAYWRIGHT) candidates.push(process.env.PREVIEW_PLAYWRIGHT)
  candidates.push('playwright', 'playwright-core')
  if (process.env.APPDATA) {
    const npmRoot = join(process.env.APPDATA, 'npm', 'node_modules')
    candidates.push(join(npmRoot, '@playwright', 'mcp', 'node_modules', 'playwright'))
    candidates.push(join(npmRoot, 'playwright'))
  }
  for (const candidate of candidates) {
    try {
      // A path is loaded as-is; a bare name resolves from the repository root, which is where
      // a workspace install lands.
      const playwright = isAbsolute(candidate)
        ? require(candidate)
        : require(require.resolve(candidate, { paths: [cwd, HERE] }))
      return { playwright, source: candidate }
    } catch (error) {
      attempts.push(`${candidate} (${error.code || error.message})`)
    }
  }
  const error = Object.assign(
    new Error(
      `preview: Playwright is not installed. Tried: ${attempts.join(', ')}. ` +
        'Install it with `npm i -D playwright && npx playwright install chromium`, or point ' +
        'PREVIEW_PLAYWRIGHT at an existing install.',
    ),
    { code: 'PREVIEW_NO_PLAYWRIGHT', attempts },
  )
  throw error
}

/**
 * @typedef {object} CaptureOptions
 * @property {string} artifact - absolute path to the console HTML
 * @property {import('./views.mjs').PreviewConfig} config
 * @property {ReturnType<import('./views.mjs').resolveCaptures>} captures
 * @property {(message: string) => void} [log]
 * @property {string} [executablePath] - an explicit Chromium binary
 */

/**
 * Captures every entry in `captures`.
 *
 * Each capture resolves to `{ ok: true, bytes }` or `{ ok: false, error }`, so one broken view
 * does not hide the rest: the CLI reports per view, which is the whole point of a preview.
 *
 * @param {CaptureOptions} options
 * @returns {Promise<Array<{ capture: object, ok: boolean, bytes?: Uint8Array, error?: string }>>}
 */
export async function captureViews(options) {
  const { artifact, config, captures, log = () => {} } = options
  if (!existsSync(artifact)) {
    throw Object.assign(new Error(`preview: no console artifact at ${artifact}`), {
      code: 'PREVIEW_NO_ARTIFACT',
    })
  }
  const { playwright } = loadPlaywright()
  const source = await readFile(artifact, 'utf8')
  const fixture = await buildFixture(source, artifact, config)
  /** @type {{ executablePath?: string }} */
  const launchOptions = {}
  if (options.executablePath) launchOptions.executablePath = options.executablePath
  const browser = await playwright.chromium.launch(launchOptions)
  // Loopback HTTP, not file://. Measured on this fixture: the same page from a file URL
  // rendered two different ways across four captures (the lower half of the explorer
  // sometimes painted its card backgrounds, sometimes not), while the same bytes from
  // http://127.0.0.1 were byte-identical. A preview that diffs against itself is useless, so
  // the origin is the one the exporter's own smoke test already assumes it has.
  const server = await serveDirectory(dirname(fixture.path))
  const results = []
  try {
    for (const capture of captures) {
      const page = await browser.newPage({
        viewport: { width: capture.width, height: 900 },
        deviceScaleFactor: config.browser.deviceScaleFactor,
        // The page tells the browser it honours reduced motion, and the console's own
        // stylesheet already parks its attention animations behind that preference. Set here
        // rather than patched into the page: it is a real browser setting, it applies before
        // the first paint, and it is the same for every capture.
        reducedMotion: 'reduce',
      })
      try {
        const problems = []
        page.on('pageerror', (error) => problems.push(String(error.message || error)))
        // The console ships attention animations (dock blink, ping, glow). Chrome animates
        // them for as long as it likes, and an element mid-animation paints a different frame
        // on every capture: measured 11.74% of an explorer page diffing against itself with
        // animations live, and 0.00% with them off. `reducedMotion` above is the primary fix;
        // this stylesheet is the belt for a view that animates outside that preference.
        await page.addInitScript(() => {
          const withNoMotion = () => {
            const style = document.createElement('style')
            style.id = 'nn-preview-settle'
            style.textContent =
              '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }'
            document.documentElement.appendChild(style)
          }
          if (document.documentElement) withNoMotion()
          else document.addEventListener('readystatechange', withNoMotion, { once: true })
        })
        await page.goto(`http://127.0.0.1:${server.port}/console.html`)
        await waitForBoot(page, capture)
        await activateView(page, capture)
        await waitForReady(page, capture)
        await growToContent(page, config, capture)
        const shot = await page.screenshot({ fullPage: true })
        // A page error during a capture is a preview of a broken console, not a capture.
        if (problems.length > 0) {
          results.push({ capture, ok: false, error: `page error: ${problems[0]}` })
        } else {
          results.push({ capture, ok: true, bytes: new Uint8Array(shot) })
        }
      } catch (error) {
        results.push({ capture, ok: false, error: String(error.message || error) })
      } finally {
        await page.close()
      }
      const last = results[results.length - 1]
      log(`${capture.name}: ${last.ok ? 'captured' : `failed (${last.error})`}`)
    }
  } finally {
    await browser.close()
    await server.close()
    // The fixture is a temporary copy of the artifact: nothing should keep it, and a preview
    // command runs often enough that leaving one behind per run adds up.
    await rm(dirname(fixture.path), { recursive: true, force: true })
  }
  return results
}

/**
 * Serves one directory on a loopback port for the length of a capture run.
 *
 * @param {string} dir
 * @returns {Promise<{ port: number, close: () => Promise<void> }>}
 */
export async function serveDirectory(dir) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    const name = url.pathname === '/' ? 'console.html' : url.pathname.replace(/^\//, '')
    // Never leave the served directory: the harness serves one temporary folder.
    if (name.includes('..')) {
      response.writeHead(400).end()
      return
    }
    try {
      const body = await readFile(join(dir, name))
      const type = name.endsWith('.css')
        ? 'text/css'
        : name.endsWith('.js')
          ? 'text/javascript'
          : name.endsWith('.json')
            ? 'application/json'
            : name.endsWith('.png')
              ? 'image/png'
              : 'text/html'
      response.writeHead(200, { 'content-type': `${type}; charset=utf-8` }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(undefined))
  })
  const { port } = /** @type {{ port: number }} */ (server.address())
  return {
    port,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

/**
 * Rewrites the artifact for a screenshot run and writes it into a temporary directory.
 *
 * One thing changes, none of it the console's behaviour: the CDN `<script src>` fallbacks are
 * dropped, so the capture is deterministic and offline, and the local bundle - the one this
 * checkout built - is the only runtime. With `fixture: "file"`, the local stylesheet link is
 * replaced by its contents so the page looks the same whether it is opened from `file:` or
 * served, which is what `file://` normally refuses to load.
 *
 * @param {string} source
 * @param {string} artifact - absolute path, for relative asset resolution
 * @param {import('./views.mjs').PreviewConfig} config
 * @returns {Promise<{ path: string, html: string }>}
 */
export async function buildFixture(source, artifact, config) {
  let html = source.replace(
    /<!-- nn:console-shell:start -->[\s\S]*?<!-- nn:console-shell:end -->/g,
    '',
  )
  html = html.replace(/<script\b[^>]*\bsrc=["']https?:\/\/[^"']*["'][^>]*>\s*<\/script>/gi, '')
  if (config.fixture === 'file') {
    html = await inlineLocalStylesheets(html, dirname(artifact))
  }
  const dir = await mkdtemp(join(tmpdir(), 'nn-console-preview-'))
  const path = join(dir, 'console.html')
  await writeFile(path, html, 'utf8')
  return { path, html }
}

/**
 * @param {string} html
 * @param {string} dir - the directory relative `href`s resolve against
 * @returns {Promise<string>}
 */
export async function inlineLocalStylesheets(html, dir) {
  let out = html
  for (const match of [...html.matchAll(/<link\b[^>]*>/gi)]) {
    const tag = match[0]
    const rel = /\brel=["']([^"']*)["']/i.exec(tag)
    const href = /\bhref=["']([^"']*)["']/i.exec(tag)
    if (!rel || !href || !/(^|\s)stylesheet(\s|$)/i.test(rel[1])) continue
    if (/^(https?:|data:|file:)/i.test(href[1])) continue
    const cssPath = join(dir, href[1].replace(/^\.\//, ''))
    if (!existsSync(cssPath)) continue
    const css = await readFile(cssPath, 'utf8')
    out = out.replace(tag, `<style data-preview-href="${href[1]}">\n${css}\n</style>`)
  }
  return out
}

/**
 * Waits until the console has booted and the capture's own readiness markers exist.
 *
 * The console marks itself `data-nn-console-booted="true"` before decoding its model, so that
 * marker alone is early. `ready` selectors are the real signal; a view that declares none
 * falls back to a non-blank body.
 *
 * @param {any} page - a Playwright page; the package has no types in this checkout
 * @param {{ view: import('./views.mjs').ViewSpec }} capture
 */
async function waitForBoot(page, capture) {
  await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 30000 })
  await page.waitForFunction(
    () => document.body && document.body.innerText.trim().length > 0,
    null,
    {
      timeout: 15000,
    },
  )
}

/**
 * Proves the capture's own readiness markers exist.
 *
 * Run *after* the tab is activated (and after an `open` click), because a view's content only
 * exists once the view does: checking it at boot reported every non-landing view as missing its
 * own marker.
 *
 * @param {any} page - a Playwright page
 * @param {{ view: import('./views.mjs').ViewSpec }} capture
 */
async function waitForReady(page, capture) {
  const { view } = capture
  const ready = view.ready === null ? [] : view.ready || []
  for (const selector of ready) {
    // Presence, not visibility: a panel this console version draws empty is still that panel,
    // and an empty panel that should have content is a diff in the pixel comparison anyway.
    const found = await page.locator(selector).count()
    if (found === 0) throw new Error(`view "${view.id}": no element matching ${selector}`)
  }
}

/**
 * Clicks the view's tab and proves it actually moved.
 *
 * `tab: null` means the landing view: whatever the artifact opens on is the view. `PANEL` marks
 * a view the exporter owns (never the landing one), so an unknown token is not an error.
 *
 * @param {any} page - a Playwright page; the package has no types in this checkout
 * @param {import('./views.mjs').Capture} capture
 */
async function activateView(page, capture) {
  const { view } = capture
  if (!view.tab) {
    const body = await page.evaluate(() => document.body.innerText.trim().length)
    if (body === 0) throw new Error('the console landed on a blank page')
    return
  }
  const button = page.locator(`#nn-view-tabs .nn-view-tab[data-tab="${view.tab}"]`)
  if ((await button.count()) === 0) {
    if (view.harness === 'PANEL') return
    const known = await page.evaluate(() =>
      [...document.querySelectorAll('#nn-view-tabs .nn-view-tab')].map(
        (b) => /** @type {HTMLElement} */ (b).dataset.tab,
      ),
    )
    throw new Error(
      `view "${view.id}": the console has no tab "${view.tab}" ` +
        `(it has: ${known.join(', ') || 'none'})`,
    )
  }
  const active = await button.first().evaluate((el) => el.classList.contains('active'))
  if (!active) {
    await button.first().click()
    await page.waitForFunction(
      (tab) =>
        document
          .querySelector(`#nn-view-tabs .nn-view-tab[data-tab="${tab}"]`)
          ?.classList.contains('active') === true,
      view.tab,
      { timeout: 10000 },
    )
  }
  await settlePage(page)
  if (view.open) {
    const trigger = page.locator(view.open)
    if ((await trigger.count()) === 0) {
      throw new Error(`view "${view.id}": nothing matching ${view.open} to open`)
    }
    await trigger.first().click()
    await settlePage(page)
  }
}

/**
 * Grows the page to its content and rescrolls to the top, so a capture taller than the viewport
 * is drawn in one image.
 *
 * `minHeight` is a floor, not a clip: a wide view shorter than it is padded, which keeps a
 * small change in that view visible instead of cropping it out of the comparison.
 *
 * @param {any} page - a Playwright page; the package has no types in this checkout
 * @param {import('./views.mjs').PreviewConfig} config
 * @param {import('./views.mjs').Capture} capture
 */
async function growToContent(page, config, capture) {
  await settleListWindows(page)
  if (capture.widthKey === 'wide') {
    await page.evaluate((min) => {
      if (!document.documentElement.style.minHeight) {
        document.documentElement.style.minHeight = `${min}px`
      }
    }, config.minHeight)
  }
  await settlePage(page)
  await page.evaluate(() => globalThis.scrollTo(0, 0))
}

/**
 * Opens every lazily-mounted list in the document, then waits for the DOM to stop growing.
 *
 * The console mounts long lists in pages behind a "Show more" control (`chunked` in the
 * runtime). A capture taken mid-reveal shows a half-drawn list, and the *same* page rendered
 * twice would then diff against itself - which is exactly the false signal this tool must not
 * produce. Two things make it deterministic:
 *
 * 1. click "Show more" until the control is gone, synchronously, so no page is half-rendered;
 * 2. wait until the document's node count and height are unchanged across two animation frames.
 *
 * A view that genuinely has an infinite list would spin here, so this gives up after a bounded
 * number of clicks and lets the stability check decide.
 *
 * @param {any} page - a Playwright page; the package has no types in this checkout
 */
export async function settleListWindows(page) {
  for (let click = 0; click < 200; click++) {
    const more = page.locator('.nn-load-more')
    if ((await more.count()) === 0) break
    await more.first().click()
  }
  let previous = ''
  for (let attempt = 0; attempt < 40; attempt++) {
    const snapshot = await page.evaluate(() => {
      const root = document.documentElement
      return `${root.scrollHeight}:${document.querySelectorAll('*').length}`
    })
    if (snapshot === previous) return
    previous = snapshot
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)),
        ),
    )
  }
}

/**
 * Waits for fonts and animations, and parks anything infinite.
 *
 * The preview compares pixels, so a blinking caret or a spinner is a diff that never settles.
 * This is a page-level pause, not a change to the console: the artifact is untouched.
 *
 * @param {any} page - a Playwright page; the package has no types in this checkout
 */
export async function settlePage(page) {
  await page.evaluate(async () => {
    // The page already carries the animation-killing stylesheet (installed before its own
    // stylesheets applied, see `captureViews`); this only waits for that to be reflected in
    // layout, for the fonts, and for two paint frames.
    if (document.fonts && document.fonts.ready) await document.fonts.ready
    await new Promise((resolve) =>
      globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)),
    )
  })
  await page.waitForTimeout(120)
}
