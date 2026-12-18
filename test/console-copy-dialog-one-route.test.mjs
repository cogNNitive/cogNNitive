/* The copy dialog tells the person ONE thing: press its Copy button, which copies the changes
   and saves the console file, then paste them into the agent and attach the file. It does not
   write to the clipboard when it opens, it does not say "copied" before a copy, and no text
   anywhere sends the person to a "Send" control that does not exist. */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bootConsole, addCommentDraft, nnConsole, consoleDir } from './helpers/console-boot.mjs'

function boot() {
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
  nnConsole.setReviewerName('Egon Spengler')
  booted.res.controller.enable()
  addCommentDraft(booted.document)
  return { ...booted, calls }
}

const sendPanelOf = (document) => document.getElementById('nn-export-panel-send')
/** The paragraphs of the Copy tab a person can read: not hidden, not inside "other ways". */
const visibleMessages = (panel) =>
  [...panel.querySelectorAll('p')].filter((p) => !p.hidden && !p.closest('details'))

describe('the copy dialog opened after a person acts (N3)', () => {
  it('shows one message, led by the context that opened it', () => {
    const { document, res, dom } = boot()
    nnConsole.openExportReview(document, res.state, { handoffLead: 'Run requested.' })
    const messages = visibleMessages(sendPanelOf(document))
    assert.equal(messages.length, 1, messages.map((p) => p.textContent).join(' | '))
    assert.match(messages[0].textContent, /^Run requested\. /)
    assert.match(messages[0].textContent, /Copy/)
    assert.doesNotMatch(
      sendPanelOf(document).textContent,
      /Copy the prompt below|Click the button below|Save this console file and attach/,
    )
    dom.window.close()
  })

  it('shows the same one message without a lead', () => {
    const { document, res, dom } = boot()
    nnConsole.openExportReview(document, res.state, { startTab: 'send' })
    assert.equal(visibleMessages(sendPanelOf(document)).length, 1)
    dom.window.close()
  })

  it('does not copy anything, or say it did, before the person presses Copy', () => {
    const { document, res, calls, dom } = boot()
    nnConsole.openExportReview(document, res.state, { handoffLead: 'Run requested.' })
    assert.equal(calls.length, 0, 'opening the dialog leaves the clipboard alone')
    assert.equal(document.querySelector('[data-nn="copy-success"]').hidden, true)
    assert.doesNotMatch(document.getElementById('nn-feedback-modal').textContent, /have been copied/)
    dom.window.close()
  })

  it('offers one primary action, named like the header button, and copies when pressed', async () => {
    const { document, res, calls, dom } = boot()
    nnConsole.openExportReview(document, res.state, { handoffLead: 'Run requested.' })
    const primary = document.querySelector('#nn-feedback-modal [data-nn="send"]')
    assert.match(primary.textContent, /^Copy 1 change$/)
    assert.equal(
      document.querySelector('#nn-navbar-actions [data-nn="export-menu"]').textContent.trim().replace(/\s*▾$/, ''),
      primary.textContent.trim(),
      'the dialog button and the header button carry the same words',
    )
    primary.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(calls.length, 1, 'the press copies the changes once')
    dom.window.close()
  })
})

describe('the words that point at a button (N5)', () => {
  const read = (name) => readFileSync(join(consoleDir, name), 'utf8')

  it('nothing tells the person to press a "Send" control the header does not have', () => {
    const stepper = read('render-procedure-stepper.js')
    assert.doesNotMatch(stepper, /Press Send/)
    assert.doesNotMatch(stepper, /Use "Send" in the header/)
    assert.doesNotMatch(stepper, /Copy the prompt below and provide/)
  })

  it('every hint names the Copy button of the top bar', () => {
    const stepper = read('render-procedure-stepper.js')
    assert.match(stepper, /Press Copy in the top bar/)
  })

  it('the toast and the unsent help name one route, not two', () => {
    const ui = require_ui()
    assert.doesNotMatch(ui.COPY.toastBody, /attach the console file/)
    assert.doesNotMatch(ui.COPY.unsentHelp, /attach the console file/)
    assert.match(ui.COPY.toastBody, /Copy/)
    assert.match(ui.COPY.exportFlow, /Copy button/)
    assert.match(ui.COPY.exportFlow, /saves this console file/)
    assert.match(ui.COPY.exportFlow, /attach the saved file/)
  })
})

import { createRequire } from 'node:module'
function require_ui() {
  return createRequire(import.meta.url)(join(consoleDir, 'ui-kit.js'))
}
