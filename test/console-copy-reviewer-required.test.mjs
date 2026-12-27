/* "Copy changes" with no name known (NEW-12, issue #1737): the dialog used to close on a copy
   that the agent would refuse (REVIEWER_REQUIRED), with no word to the person. Now the Copy
   waits for a name: the dialog stays open, the Reviewer field says "Enter your name to send"
   and has the focus. A name set in the field, or already known from the header, lets it copy. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, addCommentDraft, nnConsole } from './helpers/console-boot.mjs'

function boot({ name } = {}) {
  const calls = []
  const booted = bootConsole({
    before(doc) {
      const navbar = doc.createElement('nav')
      navbar.className = 'nn-navbar'
      doc.body.prepend(navbar)
    },
  })
  Object.defineProperty(booted.dom.window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: (text) => (calls.push(text), Promise.resolve()) },
  })
  nnConsole.setReviewerName(name || '')
  booted.res.controller.enable()
  addCommentDraft(booted.document)
  return { ...booted, calls }
}

const modalOf = (document) => document.getElementById('nn-feedback-modal')
const fieldOf = (document) => modalOf(document).querySelector('[data-nn="identifier"]')
const noteOf = (document) => modalOf(document).querySelector('[data-nn="reviewer-required"]')
const press = async (document) => {
  modalOf(document).querySelector('[data-nn="send"]').click()
  await new Promise((resolve) => setTimeout(resolve, 0))
}
const open = (document, res) => {
  nnConsole.openExportReview(document, res.state, { startTab: 'send' })
  return modalOf(document)
}

describe('Copy waits for a reviewer name (NEW-12)', () => {
  it('keeps the dialog open, copies nothing and asks for a name when none is known', async () => {
    const { document, res, calls, dom } = boot()
    open(document, res)
    assert.equal(fieldOf(document).value, '')
    assert.equal(noteOf(document), null, 'nothing is said before the press')
    await press(document)
    assert.equal(calls.length, 0, 'nothing reached the clipboard')
    const note = noteOf(document)
    assert.ok(note, 'the Reviewer field explains why')
    assert.equal(note.hidden, false)
    assert.equal(note.textContent, 'Enter your name to send')
    assert.equal(note.getAttribute('role'), 'alert')
    assert.ok(modalOf(document).contains(note))
    assert.equal(fieldOf(document).getAttribute('aria-invalid'), 'true')
    assert.equal(fieldOf(document).getAttribute('aria-describedby'), note.id)
    assert.equal(document.activeElement, fieldOf(document), 'the cursor is on the field')
    assert.equal(modalOf(document).hasAttribute('open'), true, 'the dialog stays open')
    dom.window.close()
  })

  it('treats the placeholder name as no name', async () => {
    const { document, res, calls, dom } = boot()
    open(document, res)
    fieldOf(document).value = 'Reviewer'
    await press(document)
    assert.equal(calls.length, 0)
    assert.ok(noteOf(document) && !noteOf(document).hidden)
    dom.window.close()
  })

  it('treats a blank field as no name', async () => {
    const { document, res, calls, dom } = boot()
    open(document, res)
    fieldOf(document).value = '   '
    await press(document)
    assert.equal(calls.length, 0)
    assert.ok(noteOf(document) && !noteOf(document).hidden)
    dom.window.close()
  })

  it('copies once a name is typed in the field, and remembers it', async () => {
    const { document, res, calls, dom } = boot()
    open(document, res)
    await press(document)
    assert.equal(calls.length, 0)
    const field = fieldOf(document)
    field.value = 'Egon Spengler'
    field.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    assert.equal(noteOf(document).hidden, true, 'typing takes the message away')
    assert.equal(field.hasAttribute('aria-invalid'), false)
    await press(document)
    assert.equal(calls.length, 1)
    assert.match(calls[0], /Egon Spengler/)
    assert.equal(nnConsole.getReviewerName(), 'Egon Spengler')
    dom.window.close()
  })

  it('an empty field still falls back to the name known from the header', async () => {
    const { document, res, calls, dom } = boot({ name: 'Ray Stantz' })
    open(document, res)
    fieldOf(document).value = ''
    await press(document)
    assert.equal(calls.length, 1, 'the header user signs the copy')
    assert.match(calls[0], /Ray Stantz/)
    assert.equal(noteOf(document), null)
    assert.equal(modalOf(document).hasAttribute('open'), false, 'a copy that went out closes it')
    dom.window.close()
  })

  it('forgets the message when the dialog is opened again', async () => {
    const { document, res, dom } = boot()
    open(document, res)
    await press(document)
    assert.equal(noteOf(document).hidden, false)
    open(document, res)
    assert.equal(noteOf(document).hidden, true)
    dom.window.close()
  })
})

describe('Copy from the review tab with no name', () => {
  it('switches to the Copy tab so the name field and its message are on screen', async () => {
    const { document, res, dom } = boot()
    nnConsole.openExportReview(document, res.state, { startTab: 'review' })
    await press(document)
    const panel = fieldOf(document).closest('[data-nn="export-panel"]')
    assert.ok(panel, 'the name field sits in a tab panel')
    assert.equal(panel.hidden, false)
    dom.window.close()
  })
})
