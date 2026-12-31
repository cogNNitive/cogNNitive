// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createConsoleEnv, consoleDir } from './helpers/console-review-env'

const env = createConsoleEnv()

const ELEMENTS = [
  { id: 'e1', concept: 'C', name: 'E1', slug: 'e1', hash: 'h1', fields: { owner: 'Bea' } },
]

function renderList(state: any): HTMLElement {
  const { Console } = env.loadConsole()
  const host = env.document.getElementById('nn-list-host') as HTMLElement
  Console.renderPendingList(env.document, state, undefined, host)
  return host
}

function addDraft(store: any) {
  store.addDraft({
    element_id: 'e1',
    concept: 'C',
    element: 'E1',
    base_hash: 'h1',
    kind: 'comment',
    comment: 'hi',
  })
}

function newStore() {
  const { Review } = env.loadConsole()
  return Review.createDraftStore(env.localStorage, 'm1')
}

describe('console-review-tab (unsent list of the Copy changes dialog)', () => {
  beforeEach(() => {
    env.setup('<!doctype html><html><body><div id="nn-list-host"></div></body></html>')
    env.localStorage.clear()
  })

  afterEach(() => {
    env.teardown()
    vi.restoreAllMocks()
  })

  it('artifact_shell.html no longer carries legacy .nn-review-* CSS rules', () => {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const styleBlocks = shell.match(/<style[\s\S]*?<\/style>/gi) || []
    const css = styleBlocks.join('\n')
    expect(css.includes('.nn-review-item')).toBe(false)
    expect(css.includes('.nn-review-stat')).toBe(false)
    expect(css.includes('.nn-review-list')).toBe(false)
  })

  it('lists only the unsent changes, under their count', () => {
    const store = newStore()
    addDraft(store)
    const host = renderList({ store, elements: ELEMENTS })
    expect(host.querySelector('.nn-review-count')!.textContent).toBe('1 pending change')
    const unsent = host.querySelector('.nn-changes-unsent')!
    expect(unsent.querySelector('[data-nn-component="draft-list"]')).not.toBeNull()
    expect(host.querySelector('[data-nn-component="change-history"]')).toBeNull()
  })

  it('tops the Unsent list with the publication banner while it has items', () => {
    const store = newStore()
    addDraft(store)
    const unsent = renderList({ store, elements: ELEMENTS }).querySelector('.nn-changes-unsent')!
    const banner = unsent.querySelector('[data-nn="publication-banner"]')!
    expect(banner).not.toBeNull()
    const list = unsent.querySelector('[data-nn-component="draft-list"]')!
    expect(banner.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(banner.textContent).toContain('every console generated from this domain')
  })

  it('shows the publication message as a one-line note and an empty state with nothing unsent', () => {
    const host = renderList({ store: newStore(), elements: ELEMENTS })
    const note = host.querySelector('[data-nn="publication-note"]')!
    expect(note).not.toBeNull()
    expect(note.textContent).toContain('every console generated from this domain')
    expect(host.querySelector('[data-nn="publication-banner"]')).toBeNull()
    expect(host.querySelector('.nn-review-empty')).not.toBeNull()
  })

  it('Go to element focuses the element card', () => {
    const store = newStore()
    addDraft(store)
    const card = env.document.createElement('article')
    card.id = 'el-e1'
    let scrolled = false
    ;(card as any).scrollIntoView = () => {
      scrolled = true
    }
    env.document.body.appendChild(card)
    const host = renderList({ store, elements: ELEMENTS })
    ;(host.querySelector('[data-nn="go-to"]') as HTMLButtonElement).click()
    expect(scrolled).toBe(true)
    expect(card.classList.contains('nn-highlight')).toBe(true)
  })
})
