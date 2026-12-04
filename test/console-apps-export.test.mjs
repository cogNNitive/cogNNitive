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
// A tiny fixture package (apps/sample-app): the console has no shipped app of its own.
const blueprint = resolve(here, 'fixtures', 'sample-app-package')

describe('a domaiNN with a blueprint package that ships an app', () => {
  let tmp
  let html

  before(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'nn-apps-export-'))
    await cp(samples, tmp, { recursive: true })
    // Where hydrate_blueprint writes an installed package.
    await cp(blueprint, join(tmp, 'specs', 'bluepriNNts', 'sample-blueprint', 'V_0-1-0'), {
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
      /^sample-app app bluepriNNt:sample-blueprint\/apps\/sample-app\/view\.js sha256:[0-9a-f]{12}$/m,
    )
  })

  it('registers the app as a tab and asks for consent before it renders', async () => {
    const dom = await boot()
    const doc = dom.window.document
    assert.equal(doc.getElementById('nn-view-errors'), null, 'registered without errors')
    const tab = doc.querySelector('#nn-view-tabs [data-tab="sample-app"]')
    assert.ok(tab, 'tab present')
    tab.click()
    const panel = doc.getElementById('nn-tab-sample-app')
    assert.match(panel.textContent, /not part of the Cognitive core/)
    assert.equal(panel.querySelector('.nn-app-consent-level').textContent, 'read')
    assert.equal(
      panel.querySelector('[data-role="sample-body"]'),
      null,
      'the view is not mounted yet',
    )

    panel.querySelector('.nn-app-consent button').click()
    assert.ok(panel.querySelector('[data-role="sample-body"]'), 'the view mounts after approval')

    // No domain folder is connected in a bare page: the panel offers both ways in at once.
    const domainText = () => panel.querySelector('.nn-app-access-domain')?.textContent || ''
    for (let i = 0; i < 50 && !/Not connected/.test(domainText()); i++) {
      await new Promise((r) => setTimeout(r, 20))
    }
    assert.match(domainText(), /Not connected/)
    assert.ok(panel.querySelector('[data-role="connect"]'), 'Connect domaiNN folder is visible')
    assert.ok(panel.querySelector('[data-role="add-folder"]'), 'Add folder is visible')
  })
})
