import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { consoleDir } from './helpers/console-boot.mjs'

// console-proc-nav T11 (maintainer decision, 2026-12-05): the component kit owns component
// appearance, and `nn-ui.css` only adjusts layout. Before that, 19 selectors were styled by
// both sheets, and whichever loaded later won: `.nn-mini` had one padding in the kit and another
// in the app sheet, and the visible one depended on injection order.
//
// A selector the kit's COMPONENT_CSS styles may appear in `nn-ui.css` only with layout
// properties (how the box sits and flows), never with the ones that paint it or space its inside.

const require = createRequire(import.meta.url)
const kit = require(join(consoleDir, 'ui-kit.js'))
const appCss = readFileSync(join(consoleDir, 'nn-ui.css'), 'utf8')

const LAYOUT = [
  /^display$/,
  /^position$/,
  /^(top|right|bottom|left|inset(-.+)?|z-index)$/,
  /^(flex|flex-.+|order|align-.+|justify-.+|place-.+|gap|row-gap|column-gap)$/,
  /^grid(-.+)?$/,
  /^(width|height|min-width|min-height|max-width|max-height|box-sizing)$/,
  /^overflow(-.+)?$/,
  /^(white-space|text-overflow|text-align|vertical-align)$/,
]

/** Rules of a stylesheet as `{ selectors, decls: [property] }`, at-rule bodies flattened. */
function rulesOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = []
  const stack = []
  let buf = ''
  for (const ch of text) {
    if (ch === '{') {
      const head = buf.trim()
      buf = ''
      stack.push(head.startsWith('@') ? null : { head, body: '' })
    } else if (ch === '}') {
      const open = stack.pop()
      if (open) {
        const decls = []
        for (const part of buf.split(';')) {
          const colon = part.indexOf(':')
          if (colon > 0) decls.push(part.slice(0, colon).trim().toLowerCase())
        }
        rules.push({
          selectors: open.head.split(',').map((s) => s.replace(/\s+/g, ' ').trim()),
          decls,
        })
      }
      buf = ''
    } else buf += ch
  }
  return rules
}

const kitSelectors = new Set(
  rulesOf(kit.generateTokenCss())
    .filter((r) => !r.selectors.includes(':root'))
    .flatMap((r) => r.selectors),
)

describe('the component kit owns appearance, nn-ui.css only lays out (console-proc-nav T11)', () => {
  it('sees the kit styling its own selectors', () => {
    assert.ok(kitSelectors.has('.nn-mini'), 'the kit styles the mini card')
    assert.ok(kitSelectors.has('.nn-obj-chip'), 'and the object chip')
  })

  it('never lets nn-ui.css paint or space a selector the kit already styles', () => {
    const offenders = []
    for (const rule of rulesOf(appCss)) {
      for (const selector of rule.selectors) {
        if (!kitSelectors.has(selector)) continue
        for (const decl of rule.decls) {
          if (decl.startsWith('--')) continue
          if (!LAYOUT.some((re) => re.test(decl))) offenders.push(`${selector} { ${decl} }`)
        }
      }
    }
    assert.deepEqual([...new Set(offenders)].sort(), [], 'appearance belongs to COMPONENT_CSS')
  })
})
