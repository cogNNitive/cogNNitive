import { describe, expect, it } from 'vitest'
import { parseKnowledge, parseTemplateDeclaration } from '@cognnitive/nn-core'
import type { ElementNode, TemplateDeclaration } from '@cognnitive/nn-core'
import { readTemplateDeclaration } from '../src/tools/template-agreement.js'

/**
 * A run names its template and nothing else: like every other artifact an `at` may be a
 * `{slot}` filled from the run parameters. A template file declared through a slot must
 * still be read, so the declaration is what the tool reads before it renders.
 *
 * The declaration itself is `parseTemplateDeclaration`'s; this pins the one thing the tool
 * adds, so the two cannot drift apart into two different notions of "the template".
 */

function elements(markdown: string): ElementNode[] {
  return parseKnowledge(markdown)
    .elements.entries()
    .flatMap(([, nodes]) => nodes)
}

const TEMPLATE = (file: string) => `---
level: 3
parent_spec:
  name: "artifacts_V_0-7-0"
  url: "specs/bluepriNNts/artifacts/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Fixture catalog"
---

# NN index

* [[Template]]

# NN Template

## NN Template: Sheet
file:: ${file}
target_concept:: Report
template_version:: V_1-0-0
`

const declaration = (elements: ElementNode[]): TemplateDeclaration => {
  const template = elements.find((el) => el.type === 'Template')!
  const parsed = parseTemplateDeclaration(template, elements)
  if (Array.isArray(parsed)) throw new Error(JSON.stringify(parsed))
  return parsed
}

describe('readTemplateDeclaration', () => {
  it('returns the parsed declaration as it stands', () => {
    const all = elements(TEMPLATE('templates/sheet_V_1-0-0.md'))
    expect(readTemplateDeclaration(declaration(all), {})).toEqual({
      file: 'templates/sheet_V_1-0-0.md',
      targetConcept: 'Report',
      required: [],
      templateVersion: 'V_1-0-0',
      collections: [],
      declaredFile: 'templates/sheet_V_1-0-0.md',
    })
  })

  it('fills a {slot} in the file from the run parameters', () => {
    const all = elements(TEMPLATE('templates/{kind}_V_1-0-0.md'))
    const read = readTemplateDeclaration(declaration(all), { kind: 'sheet' })

    expect(read.file).toBe('templates/sheet_V_1-0-0.md')
    // The declaration is what gets hashed: it keeps naming the slot, not one run's value.
    expect(read.declaredFile).toBe('templates/{kind}_V_1-0-0.md')
  })

  it('refuses a slot the run does not fill', () => {
    expect(() =>
      readTemplateDeclaration(declaration(elements(TEMPLATE('templates/{kind}.md'))), {}),
    ).toThrowError(/TEMPLATE_SLOT_UNFILLED/)
  })
})
