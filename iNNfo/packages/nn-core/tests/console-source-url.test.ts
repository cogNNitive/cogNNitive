// @vitest-environment node
//
// SCS S1.5: `meta.sourceUrl`. The runtime ports the retired viewer's predicate
// (`safeSourceHref`): only http(s) and relative URLs become links; any other
// scheme (javascript:, data:, ...) and a bare protocol-relative `//` are rejected
// and shown as plain text. The navbar link is built with DOM APIs, never innerHTML.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const runtimePath = join(consoleDir, 'nn-runtime.js')
const shellPath = join(consoleDir, 'artifact_shell.html')

const nodeRequire = createRequire(import.meta.url)

interface Runtime {
  safeSourceHref: (url: unknown) => string
  renderNavbarIdentity: (doc: Document, meta: any) => void
}

function loadRuntime(): Runtime {
  return nodeRequire(runtimePath) as Runtime
}

function freshDoc(): Document {
  return new JSDOM(readFileSync(shellPath, 'utf8')).window.document
}

describe('safeSourceHref', () => {
  const rt = loadRuntime()

  it('accepts http(s) and relative URLs', () => {
    expect(rt.safeSourceHref('https://example.com/doc')).toBe('https://example.com/doc')
    expect(rt.safeSourceHref('http://example.com/doc')).toBe('http://example.com/doc')
    expect(rt.safeSourceHref('docs/model.md')).toBe('docs/model.md')
  })

  it('rejects unsafe schemes and a bare protocol-relative URL', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html,<b>x</b>',
      'vbscript:x',
      '//',
      '//host',
      '//host/evil',
      '\\evil',
    ]) {
      expect(rt.safeSourceHref(bad)).toBe('')
    }
  })
})

/** The About dialog of a document carrying this meta. */
function aboutOf(meta: Record<string, unknown>): Element {
  const doc = freshDoc()
  loadRuntime().renderNavbarIdentity(doc, meta)
  vi.stubGlobal('document', doc)
  ;(doc.querySelector('.nn-navbar-info-btn') as HTMLButtonElement).click()
  vi.unstubAllGlobals()
  return doc.querySelector('.nn-about-dialog')!
}

describe('About dialog sourceUrl', () => {
  it('renders a safe sourceUrl as a link', () => {
    const a = aboutOf({ title: 'T', sourceUrl: 'https://example.com/doc' }).querySelector(
      'a.nn-source-link',
    )
    expect(a).not.toBeNull()
    expect(a!.getAttribute('href')).toBe('https://example.com/doc')
    expect(a!.textContent).toBe('source')
  })

  it('renders an unsafe sourceUrl as plain text, never a link', () => {
    const about = aboutOf({ title: 'T', sourceUrl: 'javascript:alert(1)' })
    expect(about.querySelector('.nn-about-facts a')).toBeNull()
    expect(about.querySelector('.nn-about-facts b')).toBeNull()
    expect(about.querySelector('.nn-about-facts')!.textContent).toContain('javascript:alert(1)')
  })
})
