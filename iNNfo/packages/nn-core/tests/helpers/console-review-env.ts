/**
 * Per-test JSDOM harness for the console review suites.
 *
 * vitest runs nn-core with `pool: 'forks'` + `singleFork: true`, so every
 * test file shares one process and a shared jsdom document is a singleton. The
 * console UMD sources cache references to `document` at load, so a shared
 * document leaks state between suites. A fresh JSDOM per test removes the
 * singleton entirely (the same pattern `test/console-review.test.mjs` uses).
 *
 * Usage in a suite:
 *   // @vitest-environment node
 *   const env = createConsoleEnv()
 *   beforeEach(() => env.setup())
 *   afterEach(() => env.teardown())
 *   ... env.document / env.window / env.loadConsole()
 */
import { JSDOM } from 'jsdom'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { deflateRawSync, inflateRawSync } from 'node:zlib'

export const MODEL_SLOT_RE =
  /(<script type="application\/x-nn-deflate-base64" id="nn-model">)[\s\S]*?(<\/script>)/

/** The nn-model slot holds the payload deflate-raw compressed and base64 encoded. */
export const encodeModelSlot = (model: unknown): string =>
  deflateRawSync(Buffer.from(JSON.stringify(model), 'utf8'), { level: 9 }).toString('base64')

/** The decoded JSON text of a document's nn-model slot; the page decodes it before boot. */
export const decodedModelText = (doc: Document): string => {
  const text = (doc.getElementById('nn-model')?.textContent ?? '').trim()
  return text ? inflateRawSync(Buffer.from(text, 'base64')).toString('utf8') : ''
}

/**
 * Opens the Navigator on the first model's sheets, where every element is a card. The
 * Navigator lists no card at the domain root, so a suite that inspects cards goes here
 * first. Returns the Navigator panel.
 */
export const openNavigatorCards = (
  doc: Document,
  opts: { modelId?: string; q?: string; beforeBoot?: boolean } = {},
) => {
  const win = doc.defaultView!
  const payload = JSON.parse(decodedModelText(doc) || '{}')
  const first = (payload.elements || [])[0] || {}
  const focus = opts.modelId || first.modelId || payload.meta?.modelId || 'model'
  const q = opts.q ? '&q=' + encodeURIComponent(opts.q) : ''
  const hash = '#navigator&focus=' + encodeURIComponent(String(focus)) + '&mode=sheets' + q
  if (opts.beforeBoot) {
    // No hashchange: the next boot reads the address, and a suite that boots many times
    // in one window must not wake the consoles it booted before.
    win.history.replaceState(null, '', hash)
    return null
  }
  win.location.hash = hash
  win.dispatchEvent(new win.Event('hashchange'))
  return doc.getElementById('nn-tab-navigator') as HTMLElement
}

const req = createRequire(import.meta.url)
// tests/helpers -> tests -> nn-core -> packages -> iNNfo
const iNNfoDir = join(import.meta.dirname!, '..', '..', '..', '..')
export const consoleDir = join(iNNfoDir, 'specs', 'bluepriNNts', 'console')
export const blueprintsDir = join(iNNfoDir, 'specs', 'bluepriNNts')
// SCS: one shell, no model viewer. Every suite boots `artifact_shell.html`
// through `nnConsole.boot`; the retired `model_console.html` /
// `render-model-viewer.js` are gone.
export const shellPath = join(consoleDir, 'artifact_shell.html')

const CONSOLE_SOURCES = ['ui-kit.js', 'review.js', 'nn-runtime.js']

type Env = {
  dom: JSDOM
  window: any
  document: Document
  localStorage: Storage
}

function clearCache(): void {
  for (const f of CONSOLE_SOURCES) {
    try {
      delete req.cache[req.resolve(join(consoleDir, f))]
    } catch {
      /* not resolved yet */
    }
  }
}

export function createConsoleEnv() {
  let env: Env | null = null

  function setup(shellHtml?: string): Env {
    const html = shellHtml !== undefined ? shellHtml : readFileSync(shellPath, 'utf8')
    const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' })
    const g = globalThis as any
    g.window = dom.window
    g.document = dom.window.document
    g.localStorage = dom.window.localStorage
    g.location = dom.window.location
    g.CustomEvent = dom.window.CustomEvent
    g.Event = dom.window.Event
    g.KeyboardEvent = dom.window.KeyboardEvent
    g.HTMLElement = dom.window.HTMLElement
    g.HTMLDialogElement = dom.window.HTMLDialogElement
    g.Node = dom.window.Node
    // The UMD runtime auto-boots when it sees an #nn-config slot. These suites
    // boot explicitly, so suppress the module-level auto-boot: without this the
    // document gets TWO controllers (auto + explicit), each registering its own
    // keydown listener, so `j`/`k` advance two cards per press.
    g.__innfoNoAutoBoot = true
    env = {
      dom,
      window: dom.window,
      document: dom.window.document,
      localStorage: dom.window.localStorage,
    }
    clearCache()
    return env
  }

  function teardown(): void {
    clearCache()
    const g = globalThis as any
    delete g.window
    delete g.document
    delete g.localStorage
    delete g.nnUI
    delete g.nnReview
    delete g.nnConsole
    delete g.__innfoNoAutoBoot
    env = null
  }

  /** Require the three console sources against the current document. */
  function loadConsole() {
    const g = globalThis as any
    delete g.nnUI
    delete g.nnReview
    delete g.nnConsole
    clearCache()
    g.nnUI = req(join(consoleDir, 'ui-kit.js'))
    g.nnReview = req(join(consoleDir, 'review.js'))
    g.nnConsole = req(join(consoleDir, 'nn-runtime.js'))
    return {
      UI: g.nnUI,
      Review: g.nnReview,
      Console: g.nnConsole,
    }
  }

  return {
    setup,
    teardown,
    loadConsole,
    get document(): Document {
      if (!env) throw new Error('createConsoleEnv: setup() not called')
      return env.document
    },
    get window(): any {
      if (!env) throw new Error('createConsoleEnv: setup() not called')
      return env.window
    },
    get localStorage(): Storage {
      if (!env) throw new Error('createConsoleEnv: setup() not called')
      return env.localStorage
    },
  }
}
