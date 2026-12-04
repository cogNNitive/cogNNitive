import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, cp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { runExportConsole } from '../scripts/export-console.mjs'
import { lendCompressionStreams, pageBooted } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const samples = resolve(here, '_samples_nn')
const blueprint = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'apps-demo')

describe('a domaiNN with the apps-demo blueprint installed', () => {
  let tmp
  let html

  before(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'nn-apps-export-'))
    await cp(samples, tmp, { recursive: true })
    // Where hydrate_blueprint writes an installed package.
    await cp(blueprint, join(tmp, 'specs', 'bluepriNNts', 'apps-demo', 'V_0-1-0'), {
      recursive: true,
    })
    await runExportConsole([tmp, '--domain', '--no-open'], { open: false })
    html = await readFile(join(tmp, 'domaiNN_console.html'), 'utf-8')
  })

  after(() => rm(tmp, { recursive: true, force: true }))

  const boot = async () => {
    const dom = new JSDOM(html, {
      url: 'http://localhost',
      runScripts: 'dangerously',
      beforeParse(w) {
        lendCompressionStreams(w)
        w.matchMedia = () => ({
          matches: false,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent: () => false,
        })
      },
    })
    await pageBooted(dom)
    return dom
  }

  it('lists the app in the views header with its origin', () => {
    const header = html.match(/<!-- nn-views[\s\S]*?-->/)[0]
    assert.match(
      header,
      /^file-lister app bluepriNNt:apps-demo\/apps\/file-lister\/view\.js sha256:[0-9a-f]{12}$/m,
    )
  })

  it('registers the app as a tab and asks for consent before it renders', async () => {
    const dom = await boot()
    const doc = dom.window.document
    assert.equal(doc.getElementById('nn-view-errors'), null, 'registered without errors')
    const tab = doc.querySelector('#nn-view-tabs [data-tab="file-lister"]')
    assert.ok(tab, 'tab present')
    tab.click()
    const panel = doc.getElementById('nn-tab-file-lister')
    assert.match(panel.textContent, /not part of the Cognitive core/)
    assert.equal(panel.querySelector('.nn-app-consent-level').textContent, 'read')
    assert.equal(panel.querySelector('[data-role="scan"]'), null, 'the view is not mounted yet')

    panel.querySelector('.nn-app-consent button').click()
    assert.ok(panel.querySelector('[data-role="scan"]'), 'the view mounts after approval')

    // No domain folder is connected in a bare page: the panel offers both ways in at once,
    // and the view says exactly what to click, with no failed scan first.
    for (let i = 0; i < 50 && !/Nothing is authorized yet/.test(panel.textContent); i++) {
      await new Promise((r) => setTimeout(r, 20))
    }
    assert.match(panel.textContent, /Nothing is authorized yet/)
    assert.match(panel.querySelector('.nn-app-access-domain').textContent, /Not connected/)
    assert.ok(panel.querySelector('[data-role="connect"]'), 'Connect domaiNN folder is visible')
    assert.ok(panel.querySelector('[data-role="add-folder"]'), 'Add folder is visible')
  })
})
