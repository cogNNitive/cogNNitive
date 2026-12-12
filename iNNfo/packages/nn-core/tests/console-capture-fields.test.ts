/**
 * The capture step opens the element form (design D1a, M13).
 *
 * A procedure run whose step is the `capture` of `generate_document_from_template` shows one
 * button: the same element form the console uses to create an element, in edit mode,
 * prefilled with the instance's values and holding the template's fields plus its required
 * ones. Opening it is a console action, so the step renders a button, never a form of its own.
 */
import { describe, expect, it } from 'vitest'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const stepperPath = join(consoleDir, 'render-procedure-stepper.js')

interface StepperApi {
  captureFields: (input: Record<string, unknown>) => { filter: string[]; element: string } | null
}

const stepper = createRequire(import.meta.url)(stepperPath) as StepperApi

describe('the capture step asks for the template fields', () => {
  it('lists the template fields plus its required ones, in template order', () => {
    const plan = stepper.captureFields({
      template: {
        required: ['summary'],
        collections: [{ name: 'rows', concept: 'Entry' }],
        placeholders: ['summary', 'period', 'rows', 'ignored'],
        fields: ['period', 'summary', 'other'],
      },
      instance: 'row-a_shelf@row-a',
    })

    expect(plan).not.toBeNull()
    expect(plan!.element).toBe('row-a_shelf@row-a')
    expect(plan!.filter).toEqual(['summary', 'period', 'rows'])
  })

  it('is null when the run carries no template, so the step shows no button', () => {
    expect(stepper.captureFields({ instance: 'row-a_shelf@row-a' })).toBeNull()
  })
})
