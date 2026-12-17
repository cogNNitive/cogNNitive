import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { nnConsole, bootConsole } from './helpers/console-boot.mjs'

const view = {
  id: 'pipeline',
  title: 'Pipeline',
  icon: 'chart',
  order: 20,
  kind: 'editable',
  mount() {},
}

async function until(cond, ms = 2000) {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10))
}

function boot(url) {
  const registry = nnConsole.createViewRegistry()
  registry.register(view)
  const booted = bootConsole({ registry, url, sandboxedStorage: url.startsWith('file:') })
  const { dom, document } = booted
  return {
    ...booted,
    hash: () => dom.window.location.hash,
    tab: (id) => document.querySelector(`.nn-view-tab[data-tab="${id}"]`),
    active: (id) => document.getElementById(`nn-tab-${id}`).classList.contains('active'),
    search(value) {
      const box = document.getElementById('nn-search')
      box.value = value
      box.dispatchEvent(new dom.window.Event('input'))
    },
    query: () => document.getElementById('nn-search').value,
  }
}

describe('tab and search query share the hash', () => {
  it('decodes form-encoded spaces in copied Navigator links', () => {
    const t = boot('http://localhost/#navigator&focus=one&q=concept%3AAlpha+Beta')
    assert.equal(t.query(), 'concept:Alpha Beta')
    assert.match(t.hash(), /focus=one/)
    t.dom.window.close()
  })

  it('retains view-specific parameters when refreshing a filtered link', () => {
    const t = boot('http://localhost/#pipeline&path=docs%2Fnotes&q=hello')
    assert.match(t.hash(), /path=docs%2Fnotes/)
    t.dom.window.close()
  })

  it('coalesces rapid search URL updates in a file console', async () => {
    const t = boot('file:///test-console.html#navigator')
    const history = t.dom.window.history
    let writes = 0
    let written = ''
    history.replaceState = (...args) => {
      writes++
      written = args[2]
    }
    t.search('one')
    t.search('two')
    t.search('three')
    await until(() => written.includes('q=three'))
    assert.equal(written, '#navigator&q=three')
    assert.equal(writes, 1)
    t.dom.window.close()
  })

  it('copies a link containing the current filtered view', async () => {
    const t = boot('http://localhost/#navigator')
    let copied = ''
    Object.defineProperty(t.dom.window.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value) => {
          copied = value
        },
      },
    })
    t.search('Alpha Beta')
    t.document.querySelector('[aria-label="Copy filtered link"]').click()
    await until(() => copied !== '')
    assert.equal(copied, 'http://localhost/#navigator&q=Alpha%20Beta')
    t.dom.window.close()
  })

  it('keeps the query when a tab is clicked after searching', () => {
    const t = boot('http://localhost')
    t.search('ecto')
    assert.equal(t.hash(), '#navigator&q=ecto')
    t.tab('pipeline').click()
    assert.equal(t.hash(), '#pipeline&q=ecto')
    assert.ok(t.active('pipeline'))
    assert.equal(t.query(), 'ecto')
  })

  it('keeps the tab when searching after a tab click', () => {
    const t = boot('http://localhost')
    // Navigator is the default tab; searching keeps it (a new query
    // jumps to Navigator) and the tab and query share the hash.
    t.search('ecto')
    assert.equal(t.hash(), '#navigator&q=ecto')
    t.search('')
    assert.equal(t.hash(), '#navigator')
  })

  it('does not yank the user off a tab on a refresh that does not change the query', () => {
    const t = boot('http://localhost')
    t.search('ecto')
    t.tab('pipeline').click()
    t.search('ecto')
    assert.ok(t.active('pipeline'))
  })

  it('still honors the bare #q= hash on load', () => {
    const t = boot('http://localhost/#q=ecto')
    assert.equal(t.query(), 'ecto')
    assert.ok(t.active('navigator'))
  })

  it('restores tab and query on reload', () => {
    const first = boot('http://localhost')
    first.search('ecto')
    first.tab('pipeline').click()
    const reloaded = boot(first.dom.window.location.href)
    assert.ok(reloaded.active('pipeline'))
    assert.equal(reloaded.query(), 'ecto')
    assert.equal(reloaded.hash(), '#pipeline&q=ecto')
  })

  it('selects tab and query on back and forward', async () => {
    const t = boot('http://localhost')
    t.search('ecto')
    t.tab('pipeline').click()
    assert.equal(t.hash(), '#pipeline&q=ecto')
    t.dom.window.history.back()
    await until(() => t.hash() === '#navigator&q=ecto' && t.active('navigator'))
    assert.ok(t.active('navigator'))
    assert.equal(t.query(), 'ecto')
    t.dom.window.history.forward()
    await until(() => t.hash() === '#pipeline&q=ecto' && t.active('pipeline'))
    assert.ok(t.active('pipeline'))
  })
})
