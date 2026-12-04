/**
 * A nested element belongs to its parent, wherever its own concept section sits.
 *
 * When the child's concept section is emitted before the parent's (an empty
 * `# NN Layer` above `# NN Preset` whose `### NN Layer:` children live under a
 * preset), serializing must not move the children into that earlier section.
 * Every apply_change re-serializes the whole document, so the move used to happen
 * on any unrelated edit.
 */
import { describe, it, expect } from 'vitest'
import { applyMutation, parseKnowledge, serializeKnowledge } from '../src/index.js'

const DOC = `---
spec_version: "V_0-4-0"
level: 3
title: "S"
---

# NN Series

## NN Series: S
slug:: s
budget:: 4

# NN Layer

# NN Preset

## NN Preset: Plain
slug:: plain

## NN Preset: Split
slug:: split
tags:: [split-screen]

### NN Layer: Left
slug:: left
type:: avatar

### NN Layer: Right
slug:: right
type:: media
`

describe('nested elements under a later concept section', () => {
  it('round-trips byte for byte', () => {
    expect(serializeKnowledge(parseKnowledge(DOC))).toBe(DOC)
  })

  it('an unrelated update_field changes only that field', () => {
    const model = parseKnowledge(DOC)
    const res = applyMutation(model, 'update_field', { target: 's&budget', to: 5 })
    expect(res.success, JSON.stringify(res)).toBe(true)
    expect(serializeKnowledge(res.model ?? model)).toBe(DOC.replace('budget:: 4', 'budget:: 5'))
  })

  it('a child whose parent is missing stays in its own section', () => {
    const orphan = DOC.replace(/## NN Preset: Split[\s\S]*$/, '').trimEnd() + '\n'
    const withOrphan = orphan.replace(
      '# NN Layer\n',
      '# NN Layer\n\n### NN Layer: Lost\nslug:: lost\n',
    )
    const out = serializeKnowledge(parseKnowledge(withOrphan))
    expect(out).toContain('### NN Layer: Lost')
  })
})
