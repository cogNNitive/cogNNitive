// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const req = createRequire(import.meta.url)
const consoleDir = join(import.meta.dirname!, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const uiKitPath = join(consoleDir, 'ui-kit.js')
const sinkJsPath = join(import.meta.dirname!, 'fixtures', 'console-kitchen-sink', 'kitchen-sink.js')

const UI = req(uiKitPath) as any

// Components implemented in slices b + c1 + f (c2 extends this list).
const IMPLEMENTED = [
  'status-badge',
  'element-card',
  'ku-unit',
  'citation-icon',
  'draft-list',
  'annotation-popover',
  'rail-progress',
  'toast',
  'markdown',
]

describe('console ui-kit kitchen sink', () => {
  it('the fixture boots offline with no fetch and no module system', () => {
    const js = readFileSync(sinkJsPath, 'utf8')
    expect(js).not.toContain('fetch(')
    const html = readFileSync(
      join(import.meta.dirname!, 'fixtures', 'console-kitchen-sink', 'index.html'),
      'utf8',
    )
    expect(html).not.toContain('type="module"')
    expect(html).toContain('ui-kit.js')
  })

  it('goal check: no duplicate builder names survive outside ui-kit.js and the bundle', () => {
    const banned = ['renderConceptPill', 'renderElementPill', 'renderCards', 'svgIcon']
    const offenders: string[] = []
    for (const f of readdirSync(consoleDir)) {
      if (!f.endsWith('.js')) continue
      if (f === 'ui-kit.js' || f.endsWith('.bundle.js')) continue
      const src = readFileSync(join(consoleDir, f), 'utf8')
      for (const name of banned) if (src.includes(name)) offenders.push(`${f}:${name}`)
    }
    expect(offenders).toEqual([])
  })

  it('renders every implemented data-nn-component under both themes', () => {
    for (const theme of ['light', 'dark'] as const) {
      const root = document.createElement('main')
      root.setAttribute('data-theme', theme)
      document.body.appendChild(root)
      // Mirror kitchen-sink.js build() without executing the DOMContentLoaded boot.
      root.appendChild(UI.Ku('element', { model: 'm', id: 'e', label: 'E' }))
      root.appendChild(UI.StatusBadge({ status: 'local', count: 2 }))
      root.appendChild(
        UI.ElementCard({
          id: 'card',
          name: 'Card',
          fields: [{ name: 'f', value: 'v', citations: [{ origin: 'agent', field: 'f' }] }],
        }),
      )
      root.appendChild(UI.DraftList({ drafts: [], byId: {} }))
      root.appendChild(UI.AnnotationPopover({ label: 'f', kinds: ['comment'] }, {}))
      root.appendChild(UI.RailProgress({ total: 2, pending: 1 }))
      root.appendChild(
        UI.Toast({ title: 'Change recorded', body: 'Not applied yet.' }, { doc: document }),
      )
      root.appendChild(UI.Markdown('## Title\n\n- **bold** and [safe](https://example.com)'))
      for (const name of IMPLEMENTED) {
        expect(
          root.querySelector(`[data-nn-component=${name}]`),
          `${name} must render under data-theme="${theme}"`,
        ).toBeTruthy()
      }
    }
  })
})
