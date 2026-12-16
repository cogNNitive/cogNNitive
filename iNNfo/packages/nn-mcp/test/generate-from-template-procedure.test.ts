import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseKnowledge } from '@cognnitive/nn-core'
import { procedureGraph } from '@cognnitive/nn-core'

/**
 * The generic procedure that renders a template (design D8).
 *
 * It ships in the Procedures bluepriNNt so every domaiNN carries it: one slot for the
 * template, and the four steps the design names — instantiate, capture, render, review.
 * The render itself is `render_template`; publishing is outside the procedure because a
 * closed run is what publishing consumes (M14).
 */
const SHIPPED = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'specs',
  'bluepriNNts',
  'artifacts',
  'procedures',
  'generate_document_from_template_procedures_NN.md',
)

const graph = procedureGraph(parseKnowledge(readFileSync(SHIPPED, 'utf-8')))

describe('generate_document_from_template ships in the artifacts bluepriNNt', () => {
  it('declares the four steps of the design, in order', () => {
    expect(Object.keys(graph.steps)).toEqual(['instantiate', 'capture', 'render', 'review'])
    expect(graph.steps['instantiate']!.next).toEqual(['capture'])
    expect(graph.steps['capture']!.next).toEqual(['render'])
    expect(graph.steps['render']!.next).toEqual(['review'])
    expect(graph.steps['review']!.next).toEqual([])
  })

  it('declares the template and the instance as its slots', () => {
    const parsed = parseKnowledge(readFileSync(SHIPPED, 'utf-8'))
    const slots = (parsed.frontmatter as { slots?: Array<{ name: string; required?: boolean }> })
      .slots
    expect(slots?.map((s) => s.name)).toEqual(['template', 'instance'])
    expect(slots?.every((s) => s.required === true)).toBe(true)
  })

  it('renders through the tool and closes on the review, never on a publish step', () => {
    const steps = graph.steps
    const render = steps['render']!
    // The step names the tool by its Tools element; the element in turn names the executor.
    expect(render.command).toBeUndefined()
    expect(Object.values(steps).some((step) => step.slug === 'publish')).toBe(false)
    expect(steps['review']!.stepType).toBe('decision')
    expect(steps['review']!.executor).toBe('human')
    expect(render.executor).toBe('agent')
  })

  it('models template as an external {template} input rather than an unproduced Artifact', () => {
    expect(Object.keys(graph.artifacts).sort()).toEqual(['instance-element', 'rendered-document'])
    expect(graph.steps['instantiate']!.inputs).toEqual(['{template}'])
    expect(graph.inputs.artifacts).toEqual(['{template}'])
    expect(graph.inputs.slots).toEqual(['template', 'instance'])
  })

  it('has no graph diagnostic', () => {
    const errors = graph.diagnostics.filter((d) => d.severity === 'error')
    expect(errors).toEqual([])
  })
})
