// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { installDialogStub } from './helpers/dialog-stub'

/**
 * The capture step opens the element form (design D1a, M13).
 *
 * A procedure run that renders a template needs one instance filled before the render. The
 * same dialog that creates an element edits it: `NewElementModal` in edit mode prefills the
 * element's current values, and saving hands back ONE `set_fields` payload holding only the
 * fields that changed. Ten dialogs for a ten-field sheet is the failure this avoids.
 */
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const uiKitPath = join(consoleDir, 'ui-kit.js')
const nodeRequire = createRequire(import.meta.url)

interface ModalOptions {
  doc?: Document
  onSave?: (result: Record<string, unknown>) => void
  onCancel?: () => void
}

interface UiKitApi {
  NewElementModal: (data: Record<string, unknown>, opts?: ModalOptions) => HTMLDialogElement
}

type Save = { concept: string; name: string; element: string; fields: Record<string, unknown> }

function open(data: Record<string, unknown>) {
  let saved: Save | undefined
  const kit = nodeRequire(uiKitPath) as UiKitApi
  const modal = kit.NewElementModal(data, {
    doc: document,
    onSave: (result) => {
      saved = result as Save
    },
  })
  document.body.appendChild(modal)
  return {
    modal,
    value: (role: string) => modal.querySelector(`[data-nn-role="${role}"]`) as HTMLInputElement,
    field: (name: string) => modal.querySelector(`[data-nn-field="${name}"]`) as HTMLElement | null,
    save: () => (modal.querySelector('.nn-edit-btn-save') as HTMLButtonElement).click(),
    saved: () => saved,
  }
}

const CONCEPTS = [
  {
    name: 'Row',
    fields: [
      { name: 'label', type: 'string' },
      { name: 'period', type: 'string' },
      { name: 'note', type: 'string' },
    ],
  },
]

const EDIT = {
  concepts: CONCEPTS,
  edit: {
    modelId: 'row-a_shelf',
    concept: 'Row',
    element: 'row-a',
    elementName: 'A',
    values: { label: 'rowA', period: '2026-Q1' },
  },
}

beforeEach(() => {
  document.body.innerHTML = ''
  installDialogStub(document)
})

describe('NewElementModal edit mode', () => {
  it('prefills the current values', () => {
    const form = open(EDIT)

    expect(form.value('concept')!.value).toBe('Row')
    expect(form.field('label')).not.toBeNull()
    expect((form.field('label') as HTMLInputElement).value).toBe('rowA')
    expect((form.field('period') as HTMLInputElement).value).toBe('2026-Q1')
    expect((form.field('note') as HTMLInputElement).value).toBe('')
  })

  it('saving emits one set_fields with only the changed fields', () => {
    const form = open(EDIT)

    ;(form.field('period') as HTMLInputElement).value = '2026-Q2'
    form.save()

    const saved = form.saved()!
    expect(saved.modelId).toBe('row-a_shelf')
    expect(saved.element).toBe('row-a')
    expect(saved.fields).toEqual({ period: '2026-Q2' })
  })

  it('a save with nothing changed carries no field', () => {
    const form = open(EDIT)

    form.save()

    expect(form.saved()!.fields).toEqual({})
  })

  it('labels the save control Save values when editing an existing element', () => {
    const form = open(EDIT)

    expect((form.modal.querySelector('.nn-edit-btn-save') as HTMLButtonElement).textContent).toBe(
      'Save values',
    )
  })

  it('shows the template fields plus required in template order', () => {
    const form = open({
      ...EDIT,
      edit: {
        ...EDIT.edit,
        filter: ['note', 'label'],
      },
    })

    const shown = Array.from(form.modal.querySelectorAll('[data-nn-field]')).map((el) =>
      el.getAttribute('data-nn-field'),
    )
    expect(shown).toEqual(['note', 'label'])
  })
})

/**
 * Create mode files an unsent change, never a saved element, so the save control says
 * what the gesture actually produces. "Save draft" read as a stored draft; a proposal
 * is the object the reviewer receives.
 */
describe('NewElementModal create mode', () => {
  it('labels the save control Save proposal', () => {
    const form = open({ concepts: CONCEPTS })

    expect(form.modal.getAttribute('data-nn-mode')).toBeNull()
    expect((form.modal.querySelector('.nn-edit-btn-save') as HTMLButtonElement).textContent).toBe(
      'Save proposal',
    )
  })
})
