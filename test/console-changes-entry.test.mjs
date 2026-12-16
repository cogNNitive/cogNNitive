import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  bootConsole,
  addCommentDraft,
  MODEL,
  nnConsole,
  consoleDir,
} from './helpers/console-boot.mjs'
import { draftsOf } from './helpers/console-slots.mjs'

// The console shows ONE hand-back control. It opens a Send MODAL (a <dialog>), not a dropdown
// menu; `#nn-feedback-open` is its read-only review entry — never a second export button.
function openMenu(document) {
  const trigger = document.querySelector('#nn-navbar-actions [data-nn="export-menu"]')
  assert.ok(trigger, 'the one control exists')
  const menu = document.querySelector('#nn-navbar-actions [data-nn="navbar-actions-menu"]')
  assert.equal(menu.tagName, 'DIALOG', 'the hand-back surface is a modal dialog')
  assert.equal(menu.getAttribute('role'), 'dialog')
  assert.equal(menu.getAttribute('aria-modal'), 'true')
  if (menu.getAttribute('data-open') !== 'true') trigger.click()
  assert.equal(menu.getAttribute('data-open'), 'true', 'one click opens the modal')
  assert.equal(menu.hasAttribute('open'), true, 'the modal is shown')
  assert.equal(trigger.getAttribute('aria-expanded'), 'true', 'the control reports it is open')
  return { trigger, menu }
}

function openReview(document) {
  openMenu(document)
  const review = document.getElementById('nn-feedback-open')
  assert.ok(review, 'the review entry exists')
  review.click()
  const modal = document.getElementById('nn-feedback-modal')
  assert.ok(modal.hasAttribute('open'), 'the review list opens a dialog')
  return modal
}

function menuButton(document) {
  return document.querySelector('#nn-navbar-actions [data-nn="export-menu"]')
}

function menuItem(document, key) {
  return document.querySelector(`#nn-navbar-actions [data-nn-menu="${key}"]`)
}

function withNavbar() {
  return {
    before(doc) {
      const navbar = doc.createElement('nav')
      navbar.className = 'nn-navbar'
      doc.body.prepend(navbar)
    },
  }
}

describe('one Send action for review and export', () => {
  it('offers one control whose modal holds every way back, in order', () => {
    const { document, dom } = bootConsole(withNavbar())
    const hash = dom.window.location.hash
    assert.equal(document.querySelectorAll('#nn-feedback-open').length, 1)

    const trigger = menuButton(document)
    assert.ok(trigger, 'the hand-back control is mounted in the navbar actions')
    assert.match(trigger.textContent, /Nothing to send/)
    assert.equal(trigger.getAttribute('data-nn-unsent'), null, 'nothing pending, no red state')
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog', 'the control opens a modal')
    assert.equal(trigger.getAttribute('aria-expanded'), 'false', 'the modal starts closed')

    // Every way back lives in the one modal, each with the line that explains it.
    const { menu } = openMenu(document)
    assert.deepEqual(
      [...menu.querySelectorAll('[data-nn-menu]')].map((node) => node.getAttribute('data-nn-menu')),
      [
        'copy-changeset',
        'download-changeset',
        'save-to-changes',
        'send',
        'copy-agent-prompt',
        'review',
      ],
      'copy/download the changeset, direct save, send the file, prompt fallback, review',
    )
    // jsdom has no File System Access: the direct save says why and stays disabled.
    const direct = menuItem(document, 'save-to-changes')
    assert.equal(direct.disabled, true)
    assert.match(direct.textContent, /use Send instead/)
    const sendItem = menuItem(document, 'send')
    assert.equal(sendItem.disabled, true, 'nothing pending: Send says so and is disabled')
    assert.match(sendItem.textContent, /Nothing is pending/)
    assert.match(menuItem(document, 'copy-agent-prompt').textContent, /Copy prompt/)
    assert.match(menuItem(document, 'copy-agent-prompt').textContent, /cannot attach a file/)
    assert.match(menuItem(document, 'review').textContent, /Review what you send · 0/)
    assert.match(menuItem(document, 'review').textContent, /Read-only list/)
    assert.equal(
      document.querySelector('#nn-navbar-actions .nn-navbar-actions-inner > [data-nn-menu]'),
      null,
      'no menu entry is a header peer of the control',
    )

    const modal = openReview(document)
    assert.match(modal.textContent, /No unsent changes/)
    assert.match(modal.textContent, /No applied changes yet/)
    assert.equal(modal.querySelector('[data-nn="send"]').disabled, true)
    for (const retired of ['download-changeset', 'copy-changeset-prompt', 'save-snapshot']) {
      assert.equal(
        modal.querySelectorAll(`[data-nn="${retired}"]`).length,
        0,
        `the retired ${retired} control is gone`,
      )
    }
    modal.querySelector('[data-nn="close"]').click()
    assert.equal(dom.window.location.hash, hash)
    dom.window.close()
  })

  it('derives the label from what is pending and shows nothing on hover', () => {
    const { document, res, dom } = bootConsole(withNavbar())
    res.controller.enable()
    addCommentDraft(document)

    const trigger = menuButton(document)
    assert.match(trigger.textContent, /Send 1 change/)
    assert.equal(
      trigger.getAttribute('data-nn-unsent'),
      'true',
      'unsent work turns the control red',
    )
    assert.match(
      document.getElementById('nn-feedback-open').textContent,
      /Review what you send · 1/,
    )

    // Hovering reveals nothing: the menu is the only detail surface.
    trigger.dispatchEvent(new dom.window.Event('mouseenter'))
    assert.equal(
      document.querySelector('#nn-navbar-actions [data-nn="send-preview"]'),
      null,
      'no hover panel hangs off the control',
    )
    assert.equal(
      document.querySelectorAll('#nn-navbar-actions [role="tooltip"]').length,
      0,
      'nothing is announced as a tooltip',
    )

    // Every menu entry carries its icon beside the label.
    openMenu(document)
    for (const key of ['send', 'copy-agent-prompt', 'review']) {
      assert.ok(
        menuItem(document, key).querySelector('[data-nn-menu-icon] svg'),
        `${key} has an icon`,
      )
    }

    const modal = openReview(document)
    assert.equal(modal.querySelector('[data-nn="send"]').textContent.trim(), 'Send 1 change')
    modal.querySelector('[data-nn="discard"]').click()
    assert.equal(res.state.store.drafts().length, 0)
    assert.match(menuButton(document).textContent, /Nothing to send/)
    dom.window.close()
  })

  it('keeps the author field, the change document and the discard-all confirmation', () => {
    const { document, res, dom } = bootConsole()
    res.controller.enable()
    addCommentDraft(document)
    const modal = openReview(document)
    const author = modal.querySelector('[data-nn="identifier"]')
    const textarea = modal.querySelector('[data-nn="changeset-preview"]')
    assert.equal(textarea.value, '', 'no document without an author')
    author.value = 'Tester'
    author.dispatchEvent(new dom.window.Event('input'))
    assert.match(textarea.value, /## NN Change:/)

    dom.window.confirm = () => false
    modal.querySelector('[data-nn="discard-all"]').click()
    assert.equal(res.state.store.drafts().length, 1)
    dom.window.confirm = () => true
    modal.querySelector('[data-nn="discard-all"]').click()
    assert.equal(res.state.store.drafts().length, 0)
    dom.window.close()
  })

  for (const field of ['description', 'role']) {
    it(`reverts ${field} from its actual current value into a pending proposal`, () => {
      const model = structuredClone(MODEL)
      // A domain export addresses each element as `<model>@<slug>`.
      Object.assign(model.elements[0], {
        id: 'ghost-busters@ecto-1',
        slug: 'ecto-1',
        modelId: 'ghost-busters',
      })
      model.changes = [
        {
          status: 'applied',
          changes: [
            {
              op: 'update_field',
              target: `ghost-busters@ecto-1&${field}`,
              field,
              from: 'Previous',
              to: field === 'description' ? 'Car.' : 'Interceptor',
            },
          ],
        },
      ]
      const { document, res, dom } = bootConsole({ ...withNavbar(), model })
      const modal = openReview(document)
      const revert = modal.querySelector('[data-nn="revert"]')
      assert.ok(revert, 'history exposes Revert')
      revert.click()
      const [draft] = res.state.store.drafts()
      assert.equal(draft.original, field === 'description' ? 'Car.' : 'Interceptor')
      assert.equal(draft.proposed, 'Previous')
      // The draft addresses the unit it reverts, so the card highlight can find it.
      assert.equal(draft.address, `ghost-busters@ecto-1&${field}`)
      assert.equal(draft.knowledge_id, 'ghost-busters')
      assert.equal(draft.element_slug, 'ecto-1')
      assert.equal(
        model.elements[0][field === 'description' ? field : 'name'],
        field === 'description' ? 'Car.' : 'Ecto-1',
      )
      assert.match(
        document.getElementById('nn-feedback-open').textContent,
        /Review what you send · 1/,
      )
      assert.match(menuButton(document).textContent, /Send 1 change/)
      dom.window.close()
    })
  }
})

describe('one click sends one file that carries both kinds of pending work', () => {
  it('writes a console whose nn-drafts slot holds the change and the run request', async () => {
    const { document, res, dom } = bootConsole(withNavbar())
    nnConsole.setReviewerName('Egon Spengler')
    res.controller.enable()
    addCommentDraft(document)
    res.state.store.addDraft({
      kind: 'run_start',
      procedure: 'Idea Pipeline',
      params: { idea: 'aaa' },
    })
    res.state.refreshUi()

    // The label names both kinds, so the open menu cannot be mistaken for one of them.
    const trigger = menuButton(document)
    assert.match(trigger.textContent, /Send 1 change \+ 1 action/)

    // The header holds exactly ONE control besides `+ New element`.
    const inline = document.querySelector('#nn-navbar-actions .nn-navbar-actions-inner')
    assert.deepEqual(
      [...inline.children].map((node) => node.getAttribute('data-nn')),
      ['export-menu'],
      'one control, no second trigger',
    )

    // Capture the file the menu's Send writes: the download fallback hands the blob to
    // URL.createObjectURL, which is the file the agent would receive.
    let captured = null
    const realCreate = URL.createObjectURL
    const realRevoke = URL.revokeObjectURL
    URL.createObjectURL = (blob) => {
      captured = blob
      return 'blob:capture'
    }
    URL.revokeObjectURL = () => {}

    dom.window.HTMLAnchorElement.prototype.click = function () {
      this.__clicked = true
    }

    openMenu(document)
    menuItem(document, 'send').click()
    // The write encodes the model slot first: wait for the file, not for a fixed tick.
    for (let i = 0; i < 100 && !captured; i++)
      await new Promise((resolve) => setTimeout(resolve, 10))
    URL.createObjectURL = realCreate
    URL.revokeObjectURL = realRevoke

    assert.ok(captured, 'the menu action wrote one file')
    assert.equal(
      document
        .querySelector('#nn-navbar-actions [data-nn="navbar-actions-menu"]')
        .getAttribute('data-open'),
      'false',
      'choosing an item closes the menu',
    )
    const html = await captured.text()
    const saved = draftsOf(html)
    assert.equal(saved.drafts.length, 2, 'both pending items are in the one file')
    const run = saved.drafts.find((draft) => draft.kind === 'run_start')
    assert.equal(run.procedure, 'Idea Pipeline')
    assert.deepEqual(run.params, { idea: 'aaa' })
    const change = saved.drafts.find((draft) => draft.kind !== 'run_start')
    assert.equal(change.field, 'tags')
    assert.equal(saved.uiState.reviewer, 'Egon Spengler')
    assert.match(document.querySelector('[data-nn="toast"]').textContent, /^Sent: /)
    dom.window.close()
  })
})

describe('unsent work is a durable signal, not a toast', () => {
  // `beforeunload` is the only signal a browser gives before it discards the tab.
  function fireUnload(dom) {
    const ev = new dom.window.Event('beforeunload', { cancelable: true })
    dom.window.dispatchEvent(ev)
    return ev.defaultPrevented
  }

  it('marks the Send button while the store is non-empty and clears it at zero', () => {
    const { document, res, dom } = bootConsole(withNavbar())
    const button = () => menuButton(document)
    assert.equal(
      button().hasAttribute('data-nn-unsent'),
      false,
      'a fresh console claims nothing unsent',
    )

    res.controller.enable()
    addCommentDraft(document)

    assert.equal(res.state.store.drafts().length, 1)
    assert.equal(button().getAttribute('data-nn-unsent'), 'true')
    assert.match(button().textContent, /Send 1 change/)
    assert.match(button().getAttribute('title'), /1 change or action lives only in this console/)

    res.state.store.clearDrafts(res.state.store.drafts().map((d) => d.id))
    res.state.refreshUi()
    assert.equal(
      button().hasAttribute('data-nn-unsent'),
      false,
      'zero pending items clears the state',
    )
    assert.match(button().getAttribute('title'), /Everything you can hand back/)
    dom.window.close()
  })

  it('guards beforeunload only while work is unsent, and releases at zero', () => {
    const { document, res, dom } = bootConsole(withNavbar())
    assert.equal(fireUnload(dom), false, 'nothing to lose: no warning')

    res.controller.enable()
    addCommentDraft(document)
    assert.equal(fireUnload(dom), true, 'the tab warns while a draft lives only here')

    res.state.store.clearDrafts(res.state.store.drafts().map((d) => d.id))
    res.state.refreshUi()
    assert.equal(fireUnload(dom), false, 'the guard releases when the store empties')
    dom.window.close()
  })

  it('keeps the red state but no pulse under prefers-reduced-motion', () => {
    const css = readFileSync(join(consoleDir, 'nn-ui.css'), 'utf8')
    assert.match(
      css,
      /#nn-navbar-actions \[data-nn='export-menu'\]\[data-nn-unsent='true'\]\s*\{[^}]*background:\s*#b91c1c/,
    )
    // The icon is painted by the label's colour: muted grey would leave a dark glyph
    // on the primary fill and on the red unsent state.
    assert.match(
      css,
      /#nn-navbar-actions \.nn-btn-send \.nn-btn-icon,[^{]*\{[^}]*color:\s*currentColor/,
      'the primary fill paints its icon in the label colour',
    )
    assert.match(
      css,
      /#nn-navbar-actions \[data-nn='export-menu'\]\[data-nn-unsent='true'\] \.nn-btn-icon[^{]*\{[^}]*color:\s*#ffffff\s*!important/,
      'the red state paints its icon white',
    )
    // The pulse is inside a no-preference block, so a reduced-motion client keeps
    // the red and never receives the animation at all.
    const animationAt = css.indexOf('animation: nn-unsent-attention')
    assert.ok(animationAt > -1, 'the pulse animation is declared')
    const mediaOpen = css.lastIndexOf('@media', animationAt)
    assert.match(
      css.slice(mediaOpen, animationAt),
      /prefers-reduced-motion: no-preference/,
      'the pulse only applies when the reader allows motion',
    )
  })
})

describe('the clipboard fallback stays the fallback', () => {
  it('copies the agent prompt from the menu, never from the header', () => {
    const { document, res, dom } = bootConsole(withNavbar())
    // After boot: the helper installs the jsdom store that `getReviewerName` reads.
    nnConsole.setReviewerName('Egon Spengler')
    res.controller.enable()
    addCommentDraft(document)

    const menuCopy = menuItem(document, 'copy-agent-prompt')
    assert.ok(menuCopy, 'Copy prompt is a menu entry')
    assert.match(menuCopy.textContent, /Copy prompt/)
    assert.match(menuCopy.textContent, /cannot attach a file/)

    // It composes one artifact: instructions plus the embedded changeset document.
    const prompt = nnConsole.composeAgentPrompt(res.state)
    assert.match(prompt, /# AI Agent Instructions: Apply Domain Console Changeset/)
    assert.match(prompt, /## NN Change:/)

    document.execCommand = () => true
    openMenu(document)
    menuCopy.click()
    // The menu closes after an item is chosen.
    assert.equal(
      document
        .querySelector('#nn-navbar-actions [data-nn="navbar-actions-menu"]')
        .getAttribute('data-open'),
      'false',
    )
    dom.window.close()
  })

  // The prompt is the same document Send writes, so a run request has to travel in it too:
  // the agent reads `## NN Run Request` or it never starts the procedure.
  it('carries a run request as an NN Run Request block, never as an unresolved change', () => {
    const { document, res, dom } = bootConsole(withNavbar())
    nnConsole.setReviewerName('Egon Spengler')
    res.controller.enable()
    res.state.store.addDraft({
      kind: 'run_start',
      procedure: 'capture-messages',
      params: { name: 'guide' },
    })
    res.state.refreshUi()

    const prompt = nnConsole.composeAgentPrompt(res.state)
    // The block names the draft it came from, so the agent can answer it by id.
    const id = res.state.store.drafts()[0].id
    assert.match(prompt, new RegExp('^## NN Run Request: ' + id + '$', 'm'), 'its own block')
    assert.match(prompt, /^kind:: run_start$/m)
    assert.match(prompt, /^procedure:: capture-messages$/m)
    assert.match(prompt, /^params:: \{"name":"guide"\}$/m)
    // A run request is an action, not a change: there is nothing to resolve and nothing to
    // report as unresolved, and the normative document is still embedded.
    assert.doesNotMatch(prompt, /\(unresolved\)/)
    assert.doesNotMatch(prompt, /## Blocking Problems/)
    assert.match(prompt, /### Normative Changeset Document/)
    assert.match(prompt, /```markdown(?:\r?\n)---(?:\r?\n)/)
    dom.window.close()
  })
})
