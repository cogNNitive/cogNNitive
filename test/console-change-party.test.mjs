import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { bootConsole, nnConsole, consoleDir, addCommentDraft } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

const require = createRequire(import.meta.url)
const nnUI = require(join(consoleDir, 'ui-kit.js'))
const nnFsa = require(join(consoleDir, 'nn-fsa.js'))

const schema = { concepts: [{ name: 'User' }, { name: 'Business' }] }

function modelWithChanges(changes) {
  const base = usersModel()
  return {
    ...base,
    meta: { ...base.meta, changesBlueprintVersion: 'V_0-1-0', knowledge_slug: 'ghost-busters' },
    changes,
  }
}

function appliedChanges({ author = 'lucas', reviewer = 'ana' } = {}) {
  return [
    {
      path: 'changes/c1_changes_NN.md',
      title: 'C',
      status: 'applied',
      author: 'agent',
      ...(reviewer ? { reviewer } : {}),
      changes: [
        {
          id: 'c-01',
          op: 'comment',
          target: 'business@enterprise',
          notes: 'note',
          author,
          status: 'applied',
        },
      ],
    },
  ]
}

function openSheet(document, changes) {
  const history = nnUI.ChangeHistory(
    { changes },
    { doc: document, userOf: nnConsole.userNamed, renderAvatar: nnConsole.renderAvatar },
  )
  document.body.appendChild(history)
  const sheet = history.querySelector('[data-nn-change-sheet]')
  assert.ok(sheet, 'the change sheet rendered')
  if (sheet.getAttribute('data-open') !== 'true') {
    const toggle = sheet.querySelector('.nn-card-toggle')
    if (toggle) toggle.click()
  }
  return sheet
}

function fieldOf(sheet, label) {
  return [...sheet.querySelectorAll('[data-field]')].find(
    (node) => node.getAttribute('data-field') === label,
  )
}

describe('change attribution in the console (#1637)', () => {
  afterEach(() => {
    try {
      localStorage.clear()
    } catch {
      /* sandboxed storage test */
    }
  })

  it('shows the author and reviewer with avatars when they are users', () => {
    const { document } = bootConsole({
      model: modelWithChanges(appliedChanges({ author: 'LUCAS', reviewer: 'ana' })),
      schema,
    })
    const sheet = openSheet(document, appliedChanges({ author: 'LUCAS', reviewer: 'ana' }))
    const proposed = fieldOf(sheet, 'Proposed by')
    const approved = fieldOf(sheet, 'Approved by')
    assert.ok(proposed, 'the sheet labels the author row "Proposed by"')
    assert.ok(approved, 'the sheet labels the reviewer row "Approved by"')
    assert.equal(proposed.querySelector('.nn-avatar')?.textContent, 'LC')
    assert.match(proposed.textContent, /Lucas Cervera/)
    assert.equal(approved.querySelector('.nn-avatar')?.textContent, 'AR')
    assert.match(approved.textContent, /Ana Ruiz/)
  })

  it('shows plain text when they are not users', () => {
    const { document } = bootConsole({
      model: modelWithChanges(appliedChanges({ author: 'OpenCode', reviewer: 'Lucás' })),
      schema,
    })
    const sheet = openSheet(document, appliedChanges({ author: 'OpenCode', reviewer: 'Lucás' }))
    const proposed = fieldOf(sheet, 'Proposed by')
    const approved = fieldOf(sheet, 'Approved by')
    assert.ok(proposed && approved)
    assert.equal(proposed.querySelector('.nn-avatar'), null)
    assert.equal(approved.querySelector('.nn-avatar'), null)
    assert.match(proposed.textContent, /OpenCode/)
    assert.match(approved.textContent, /Lucás/, 'no accent folding: Lucás is not lucas')
  })

  it('a proposed change shows no Approved by', () => {
    const { document } = bootConsole({ model: usersModel(), schema })
    const sheet = nnUI.changeSheet(
      {
        entry: {
          id: 'c-01',
          op: 'comment',
          target: 'business@enterprise',
          status: 'proposed',
          author: 'lucas',
          reviewer: 'ana',
        },
        variant: 'applied',
      },
      { doc: document, userOf: nnConsole.userNamed, renderAvatar: nnConsole.renderAvatar },
    )
    document.body.appendChild(sheet)
    const toggle = sheet.querySelector('.nn-card-toggle')
    if (toggle) toggle.click()
    assert.ok(fieldOf(sheet, 'Proposed by'), 'the author row still shows')
    assert.equal(fieldOf(sheet, 'Approved by'), undefined, 'a proposed change is not approved')
  })

  it('an applied change without reviewer shows none', () => {
    const { document } = bootConsole({
      model: modelWithChanges(appliedChanges({ author: 'lucas', reviewer: null })),
      schema,
    })
    const sheet = openSheet(document, appliedChanges({ author: 'lucas', reviewer: null }))
    assert.ok(fieldOf(sheet, 'Proposed by'))
    assert.equal(fieldOf(sheet, 'Approved by'), undefined)
  })

  it('chat:lucas resolves to lucas', () => {
    const { document } = bootConsole({
      model: modelWithChanges(appliedChanges({ author: 'chat:lucas', reviewer: 'chat:ana' })),
      schema,
    })
    const sheet = openSheet(
      document,
      appliedChanges({ author: 'chat:lucas', reviewer: 'chat:ana' }),
    )
    const proposed = fieldOf(sheet, 'Proposed by')
    const approved = fieldOf(sheet, 'Approved by')
    assert.equal(proposed.querySelector('.nn-change-party')?.getAttribute('data-nn-user'), 'lucas')
    assert.equal(proposed.querySelector('.nn-avatar')?.textContent, 'LC')
    assert.equal(approved.querySelector('.nn-change-party')?.getAttribute('data-nn-user'), 'ana')
    assert.equal(approved.querySelector('.nn-avatar')?.textContent, 'AR')
  })

  it('picking a user still produces the same changeset filename slug', () => {
    const stamp = '20261109T120000Z'
    assert.equal(nnFsa.slugifyReviewer('lucas'), 'lucas')
    assert.equal(
      nnFsa.changesetFilename({ workspaceId: 'ws-1', reviewer: 'lucas', stamp }),
      'ws-1_lucas_' + stamp + '_changes_NN.md',
    )
    const { document, res } = bootConsole({
      model: modelWithChanges([]),
      schema,
      url: 'http://localhost/#user=lucas',
    })
    res.controller.enable()
    addCommentDraft(document)
    const composed = nnConsole.composeExport(res.state, 'lucas')
    assert.equal(composed.ok, true, JSON.stringify(composed.errors))
    assert.match(composed.changesetFilename, /^ghost-busters_lucas_\d{8}T\d{6}Z_changes_NN\.md$/)
    assert.match(composed.changesetText, /^author: "lucas"$/m)
  })
})
