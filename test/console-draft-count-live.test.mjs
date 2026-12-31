import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, addCommentDraft, openElementCard } from './helpers/console-boot.mjs'

const menu = (document) => document.querySelector('#nn-navbar-actions [data-nn="export-menu"]')
const dialogCount = (document) =>
  document.querySelector('#nn-feedback-modal .nn-review-count').textContent

describe('S1b: draft count stays live without reload', () => {
  it('saving a draft updates the Copy control and the dialog text', () => {
    const { document, res } = bootConsole()
    assert.ok(res.controller, 'review controller present')
    res.controller.enable()
    assert.match(menu(document).textContent, /Nothing to copy/)

    addCommentDraft(document)

    assert.match(menu(document).textContent, /Copy 1 change/)
    menu(document).click()
    assert.match(dialogCount(document), /^1 pending change/)
  })

  it('deleting a draft from the dialog updates both', () => {
    const { document, res } = bootConsole()
    res.controller.enable()
    addCommentDraft(document)
    menu(document).click()
    const del = document.querySelector('#nn-feedback-modal [data-nn="discard"]')
    assert.ok(del, 'delete control rendered in the dialog')
    del.click()
    assert.match(menu(document).textContent, /Nothing to copy/)
    assert.match(dialogCount(document), /^0 pending changes/)
  })

  it('saving a draft keeps the mounted card node', () => {
    const { document, res } = bootConsole()
    res.controller.enable()
    const card = openElementCard(document)
    assert.ok(card, 'card mounted')
    const control = card.querySelector('.nn-ku-more')
    assert.ok(control, 'name pencil control decorated')

    // Editing happens in the unit modal now, so the card is not the saved surface
    // any more: what must survive is the card's DOM identity, not a focus parked on
    // it (the popover-era assertion this test used to make).
    addCommentDraft(document)

    const after = document.querySelector('#nn-tab-navigator [data-element-id="ecto-1"]')
    assert.equal(after, card, 'card DOM node identity preserved')
    assert.ok(card.contains(control), 'control still inside the same card')
    assert.match(menu(document).textContent, /Copy 1 change/)
  })

  it('records a change as ONE state badge on the row, without remounting the card', () => {
    const { document, res } = bootConsole()
    res.controller.enable()
    const card = openElementCard(document)
    assert.equal(
      card.querySelector('[data-nn-component="reviewed-toggle"]'),
      null,
      'no reviewed mark',
    )

    addCommentDraft(document)

    const after = document.querySelector('#nn-tab-navigator [data-element-id="ecto-1"]')
    assert.equal(after, card, 'card DOM node identity preserved')
    const badges = after.querySelectorAll(
      '[data-nn-change-state] [data-nn-component="status-badge"]',
    )
    assert.equal(badges.length, 1, 'exactly one change-state signal per row')
    assert.equal(badges[0].getAttribute('data-status'), 'local')
  })
})
