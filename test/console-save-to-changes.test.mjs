/**
 * test/console-save-to-changes.test.mjs
 *
 * UP-12: approving a review gate must not need a copy-paste. "Save to changes/" writes the
 * pending model changes straight into the connected domaiNN's `changes/` folder, one
 * changeset per model, so a verdict on one episode never travels in another episode's file.
 * The picker, the handle store and the file system are fakes; nn-fsa's writer is real.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'

import { nnConsole, consoleDir } from './helpers/console-boot.mjs'

const require = createRequire(import.meta.url)
const nnFsa = require(join(consoleDir, 'nn-fsa.js'))

const HASH = 'a'.repeat(64)
const SECRET = '5f3c1a9e'.repeat(8)
const DOMAIN = '---\nname: "Demo"\nworkspace_id: "ws-1"\n---\n\n# NN DomaiNN\n'

function fakeDirectory(domainText = DOMAIN) {
  const changes = new Map()
  const changesDir = {
    async getFileHandle(name, options = {}) {
      if (changes.has(name)) return changes.get(name)
      if (!options.create)
        throw Object.assign(new Error('not found'), { name: 'NotFoundError', code: 8 })
      const file = {
        text: '',
        async createWritable() {
          return {
            write: async (value) => {
              file.text = value
            },
            close: async () => {},
          }
        },
      }
      changes.set(name, file)
      return file
    },
  }
  return {
    changes,
    async getFileHandle(name) {
      if (name === 'domaiNN_NN.md')
        return { getFile: async () => ({ text: async () => domainText }) }
      throw Object.assign(new Error('not found'), { name: 'NotFoundError', code: 8 })
    },
    async getDirectoryHandle() {
      return changesDir
    },
    queryPermission: async () => 'granted',
  }
}

function memoryStore() {
  const map = new Map()
  return { get: async (k) => map.get(k) || null, set: async (k, v) => void map.set(k, v) }
}

// The real store gives every draft an id when it is saved; these fakes do the same.
const verdictOn = (target) => ({
  ...nnConsole.verdictDraft({ gate: 'script', target, verdict: 'approved', reviewed_hash: HASH }),
  id: 'd-' + target.replace(/[^a-z0-9]+/g, '-'),
})

function stateWith(drafts, meta = {}) {
  let current = drafts.slice()
  return {
    modelTitle: 'Series',
    modelId: 's/e1',
    meta: {
      changesBlueprintVersion: 'V_0-8-1',
      consoleSecret: SECRET,
      workspaceId: 'ws-1',
      ...meta,
    },
    store: {
      drafts: () => current.slice(),
      clearDrafts: (ids) => {
        current = current.filter((d) => ids.indexOf(d.id) === -1)
      },
    },
  }
}

const RUN = { id: 'run-1', kind: 'run_start', procedure: 'produce' }

test('pending changes are grouped per model, and run actions get their own group', () => {
  const state = stateWith([
    verdictOn('s/e1@one'),
    RUN,
    verdictOn('s/e2@two'),
    verdictOn('s/e1@three'),
  ])
  const groups = nnConsole.changeGroupsOf(state)
  // A run request belongs to no model, but it still travels to changes/ so a procedure can
  // be advanced with no agent present: it gets the one group that is not a model.
  assert.deepEqual(
    groups.map((g) => [g.model, g.drafts.length, g.runRequests]),
    [
      ['s/e1', 2, false],
      ['run-requests', 1, true],
      ['s/e2', 1, false],
    ],
  )
})

test('Save to changes/ writes one sealed changeset per model into changes/ and drops what it saved', async () => {
  const dir = fakeDirectory()
  const win = { nnFsa, showDirectoryPicker: async () => dir }
  const state = stateWith([verdictOn('s/e1@one'), RUN, verdictOn('s/e2@two')])

  const result = await nnConsole.saveChangesToDomain(null, state, {
    win,
    store: memoryStore(),
    reviewer: 'Ana',
    now: () => new Date('2026-12-03T10:00:00Z'),
  })

  assert.equal(result.ok, true, JSON.stringify(result))
  const names = [...dir.changes.keys()].sort()
  // One file per model, plus the one that carries the run request: a procedure can be
  // advanced with no agent present, so the run start is saved rather than left for Send.
  assert.equal(names.length, 3, 'one file per model plus the run request')
  for (const name of names) assert.match(name, /^ws-1_ana_\d{8}T\d{6}Z_changes_NN\.md$/)
  const texts = names.map((n) => dir.changes.get(n).text)
  const e1 = texts.find((t) => t.includes('s/e1@one'))
  const e2 = texts.find((t) => t.includes('s/e2@two'))
  assert.ok(e1 && e2, 'each model has its own file')
  assert.doesNotMatch(e1, /s\/e2@two/, "episode 2's verdict never travels in episode 1's file")
  assert.doesNotMatch(e2, /s\/e1@one/)
  const runFile = texts.find((t) => t.includes('## NN Run Request'))
  assert.ok(runFile, 'the run request has its own file')
  assert.match(runFile, /kind:: run_start/)
  assert.match(runFile, /procedure:: produce/)
  // The seal marks a human decision; a run request is an action, not a verdict, so its
  // file carries none and the model changesets still do.
  for (const text of texts.filter((t) => t !== runFile))
    assert.match(text, /^console_seal: "?[0-9a-f]{64}"?$/m, 'sealed')
  assert.deepEqual(
    state.store.drafts().map((d) => d.kind),
    [],
    'every draft was written, the run action included',
  )
})

test('a run request alone is saved to changes/ with its created_at and clears the draft', async () => {
  const dir = fakeDirectory()
  const win = { nnFsa, showDirectoryPicker: async () => dir }
  const runStart = {
    id: 'run-solo',
    kind: 'run_start',
    procedure: 'produce',
    params: { doc: 'guide' },
    created_at: '2026-12-09T12:00:00.000Z',
  }
  const handoff = { id: 'ho-1', kind: 'run_handoff', run: 'r1', choice: 'agent' }
  const state = stateWith([runStart, handoff])

  const result = await nnConsole.saveChangesToDomain(null, state, {
    win,
    store: memoryStore(),
    reviewer: 'Ana',
    now: () => new Date('2026-12-09T12:00:00Z'),
  })

  assert.equal(result.ok, true, JSON.stringify(result))
  assert.equal(dir.changes.size, 1, 'one changeset for run requests')
  const [text] = [...dir.changes.values()].map((f) => f.text)
  assert.match(text, /## NN Run Request: run-solo/)
  assert.match(text, /kind:: run_start/)
  assert.match(text, /procedure:: produce/)
  assert.match(text, /created_at:: 2026-12-09T12:00:00\.000Z/)
  assert.match(text, /## NN Run Request: ho-1/)
  assert.match(text, /kind:: run_handoff/)
  assert.match(text, /choice:: agent/)
  assert.equal(state.store.drafts().length, 0)
})

test('a folder of another domaiNN writes nothing and keeps every draft', async () => {
  const dir = fakeDirectory(DOMAIN.replace('ws-1', 'ws-other'))
  const win = { nnFsa, showDirectoryPicker: async () => dir }
  const state = stateWith([verdictOn('s/e1@one')])
  const result = await nnConsole.saveChangesToDomain(null, state, {
    win,
    store: memoryStore(),
    reviewer: 'Ana',
  })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'workspace-mismatch')
  assert.equal(dir.changes.size, 0)
  assert.equal(state.store.drafts().length, 1)
})

test('a browser without File System Access refuses and keeps every draft', async () => {
  const state = stateWith([verdictOn('s/e1@one')])
  const result = await nnConsole.saveChangesToDomain(null, state, {
    win: { nnFsa },
    store: memoryStore(),
    reviewer: 'Ana',
  })
  assert.equal(result.ok, false)
  assert.equal(result.reason, 'fsa-unavailable')
  assert.equal(state.store.drafts().length, 1)
})

test('the export menu offers Save to changes/ only when it can write', () => {
  // Save names an author, so the identifier is set before the availability question is asked.
  nnConsole.setReviewerName('Ana')
  const summary = { total: 1, changes: 1, actions: 0, label: 'Send 1 change' }
  const can = nnConsole.exportMenuItemsOf(summary, '', { available: true })
  const cannot = nnConsole.exportMenuItemsOf(summary, '', {
    available: false,
    reason: 'Needs Chrome',
  })
  const item = (items) => items.find((i) => i.key === 'save-to-changes')
  assert.ok(item(can), 'the menu carries the direct save')
  assert.equal(item(can).disabled, false)
  assert.equal(item(cannot).disabled, true)
  assert.match(item(cannot).help, /Needs Chrome/)
})

test('the saved notice carries one agent phrase and one administrator text', () => {
  const texts = nnConsole.savedChangesTexts(['changes/a.md'], 'ws-1')
  assert.equal(texts.agent, 'Apply the changeset changes/a.md')
  assert.match(texts.admin, /^I have saved changes in changes\/a\.md \(domaiNN ws-1\)\./)
  assert.match(texts.admin, /pending to be applied\.$/)

  const many = nnConsole.savedChangesTexts(['changes/a.md', 'changes/b.md'], '')
  assert.equal(many.agent, 'Apply the changesets changes/a.md, changes/b.md')
  assert.match(many.admin, /changes\/a\.md, changes\/b\.md\./, 'every path, no workspace id')
  assert.doesNotMatch(many.admin, /domaiNN /)
})

test('a successful save shows the location and two one-click copy buttons', async () => {
  const dom = new JSDOM('<!doctype html><body></body>')
  const doc = dom.window.document
  const copied = []
  Object.defineProperty(dom.window, 'navigator', {
    value: { clipboard: { writeText: async (t) => void copied.push(t) } },
  })
  const win = { nnFsa, showDirectoryPicker: async () => fakeDirectory() }
  const state = stateWith([verdictOn('s/e1@one')])
  const result = await nnConsole.saveChangesToDomain(doc, state, {
    win,
    store: memoryStore(),
    reviewer: 'Ana',
  })

  assert.equal(result.ok, true)
  assert.deepEqual(result.texts, nnConsole.savedChangesTexts(result.files, 'ws-1'))
  const panel = doc.querySelector('[data-nn="saved-changes"]')
  assert.ok(panel, 'the notice is on screen')
  assert.ok(panel.textContent.includes(result.files[0]), 'it names where the changeset is')
  panel.querySelector('[data-nn="copy-agent-phrase"]').click()
  panel.querySelector('[data-nn="copy-admin-text"]').click()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(copied, [result.texts.agent, result.texts.admin])
  panel.querySelector('[data-nn="close"]').click()
  assert.equal(doc.querySelector('[data-nn="saved-changes"]'), null, 'it can be dismissed')
})

test('a failed save keeps the error toast and shows no saved notice', async () => {
  const dom = new JSDOM('<!doctype html><body></body>')
  const doc = dom.window.document
  const win = { nnFsa, showDirectoryPicker: async () => fakeDirectory(DOMAIN.replace('ws-1', 'x')) }
  const result = await nnConsole.saveChangesToDomain(doc, stateWith([verdictOn('s/e1@one')]), {
    win,
    store: memoryStore(),
    reviewer: 'Ana',
  })
  assert.equal(result.ok, false)
  assert.equal(result.texts, undefined)
  assert.equal(doc.querySelector('[data-nn="saved-changes"]'), null)
  assert.equal(doc.querySelector('[data-nn="toast"]').getAttribute('role'), 'alert')
})
