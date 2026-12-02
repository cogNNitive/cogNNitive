import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const templatesDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts')
const repoRoot = join(here, '..', '..', '..', '..')

const assets = {
  shell: join(templatesDir, 'console', 'artifact_shell.html'),
}

// Markers that would indicate a duplicated inline copy of the shared runtime.
// Static <script src="...nn-runtime.js"> tags are REQUIRED (not markers).
const INLINE_RUNTIME_MARKERS = [
  'INNFO_RUNTIME_INLINE',
  'nn-runtime-inline',
  'window.nnConsole=',
  'window.nnConsole =',
]

function readAsset(path: string): string {
  return readFileSync(path, 'utf8')
}

describe.each([['shell', assets.shell]])('%s console asset', (_name, path) => {
  it('declares an nn-config block with a needs[] capability list', () => {
    const html = readAsset(path)
    expect(html).toContain('id="nn-config"')
    const match = html.match(/<script[^>]*id="nn-config"[^>]*>([\s\S]*?)<\/script>/)
    expect(match).not.toBe(null)
    const config = JSON.parse((match as RegExpMatchArray)[1]) as { needs: string[] }
    expect(Array.isArray(config.needs)).toBe(true)
    expect(config.needs.length).toBeGreaterThan(0)
  })

  it('loads a shared runtime via static script tags', () => {
    const html = readAsset(path)
    expect(html).toMatch(/nn-(runtime|console\.bundle)\.js/)
    expect(html).not.toContain('type="module"')
  })

  it('ships no duplicated inline runtime block', () => {
    const html = readAsset(path)
    for (const marker of INLINE_RUNTIME_MARKERS) {
      expect(html).not.toContain(marker)
    }
  })
})

describe('artifact_shell slot payloads', () => {
  it('keeps the #nn-schema and #nn-model slots', () => {
    const html = readAsset(assets.shell)
    expect(html).toContain('id="nn-schema"')
    expect(html).toContain('id="nn-model"')
  })
})

// The single shell (artifact_shell.html) keeps the shared slots and the ref
// dialog; the runtime creates #nn-citation-dialog on demand and the
// citation-icon colour rules live in the kit (data-origin driven).
describe('single shell + kit citation styling', () => {
  it('keeps the shared slots and the ref dialog, without legacy cite-icon rules', () => {
    const html = readAsset(assets.shell)
    expect(html).toContain('id="nn-schema"')
    expect(html).toContain('id="nn-model"')
    expect(html).toContain('id="nn-ref-dialog"')
    expect(html).not.toContain('.cite-icon.cite-agent')
  })

  it('ships origin tokens and rules in nnUI', () => {
    const kit = readAsset(join(templatesDir, 'console', 'ui-kit.js'))
    for (const origin of ['agent', 'human', 'reviewer', 'document', 'error']) {
      expect(kit).toContain(`--nn-origin-${origin}`)
    }
    expect(kit).toContain('[data-origin=agent]')
  })
})
