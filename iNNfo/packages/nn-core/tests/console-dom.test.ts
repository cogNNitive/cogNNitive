// @vitest-environment jsdom
import {
  encodeModelSlot,
  decodedModelText,
  MODEL_SLOT_RE,
  openNavigatorCards,
} from './helpers/console-review-env'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

/**
 * DOM-level contract of the generated console, previously asserted by the
 * Playwright suite `16-nn-console.spec.ts` (deleted).
 *
 * That suite drove a real Chromium, so nothing ran it: Playwright was never
 * wired into CI. Most of what it checked was pure logic reached through
 * `page.evaluate` â€” `slugify`, slot parsing, tree helpers and the changeset
 * export â€” and all of that already has gated coverage in
 * `console-export-naming.test.ts`, `console-runtime.test.ts` and
 * nn-trannsform's `test-scanner.js`. Duplicating it here would add no signal.
 *
 * What had NO gated coverage is the DOM wiring below: that booting the runtime
 * against the shell's slots actually paints a banner, rail and cards, that
 * the search box filters the rendered cards (not just `filterElements`), and
 * that the export button refuses to emit a file until an identifier is typed.
 * The runtime is UMD and guards its own auto-boot, so jsdom is enough â€”
 * no browser needed.
 */

const req = createRequire(import.meta.url)
const consoleDir = join(import.meta.dirname!, '..', '..', '..', 'specs', 'bluepriNNts', 'console')

type ConsoleApi = {
  boot: (doc: Document) => void
  setReviewerName: (name: string) => string
}

const schemaFixture = { concepts: [{ name: 'Goal' }, { name: 'Metric' }] }
const modelFixture = {
  meta: {
    title: 'Acme',
    modelId: 'acme',
    changesBlueprintVersion: 'V_0-3-0',
    models: [{ id: 'acme', title: 'Acme', version: 'V_0-1-0', sha256: 'aa'.repeat(32) }],
  },
  elements: [
    {
      id: 'goal-grow',
      concept: 'Goal',
      name: 'Grow',
      description: 'Grow the business',
      fields: { owner: 'Reviewer' },
    },
    {
      id: 'metric-churn',
      concept: 'Metric',
      name: 'Churn',
      description: 'Monthly logo churn',
      fields: {},
    },
  ],
  matrices: [],
}

/**
 * Fills the shipped shell's JSON slots and drops its `<script src>` tags.
 * The runtime is loaded through `require` instead, so leaving the tags in only
 * keeps the shell self-contained (jsdom would not run them anyway).
 */
function renderShell(): void {
  const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
  const filled = shell
    .replace(
      /(<script type="application\/json" id="nn-schema">)[\s\S]*?(<\/script>)/,
      `$1${JSON.stringify(schemaFixture)}$2`,
    )
    .replace(MODEL_SLOT_RE, `$1${encodeModelSlot(modelFixture)}$2`)
    .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '')
  document.documentElement.innerHTML = filled
}

function bootConsole(): ConsoleApi {
  const api = req(join(consoleDir, 'nn-runtime.js')) as ConsoleApi
  api.boot(document, { modelText: decodedModelText(document) })
  return api
}

function typeInto(selector: string, value: string): void {
  const input = document.querySelector(selector) as HTMLInputElement
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('nn-console â€” rendered DOM', () => {
  beforeEach(() => {
    renderShell()
  })

  it('paints the banner, concept rail and one card per element from the slots', () => {
    bootConsole()
    openNavigatorCards(document)

    const banner =
      (document.getElementById('nn-feedback-banner') || document.getElementById('nn-banner'))!
        .textContent ?? ''
    expect(banner).toContain('Acme')
    expect(banner).toContain('V_0-1-0')

    expect(document.getElementById('nn-rail')).toBeNull()
    const concepts = [
      ...document.querySelectorAll('#nn-filter-scope [data-scope-facet="concept"] .nn-facet-item'),
    ].map((n) => n.textContent ?? '')
    expect(concepts.join(' ')).toContain('Goal')
    expect(concepts.join(' ')).toContain('Metric')

    const titles = [
      ...document.querySelectorAll('.nn-card .nn-card-head [data-ku-kind=element]'),
    ].map((n) => n.textContent)
    expect(titles).toEqual(['Grow', 'Churn'])
  })

  it('filters the rendered cards as the reviewer types, and restores them when cleared', () => {
    bootConsole()
    openNavigatorCards(document)

    typeInto('#nn-search', 'grow')
    expect(
      [...document.querySelectorAll('.nn-card .nn-card-head [data-ku-kind=element]')].map(
        (n) => n.textContent,
      ),
    ).toEqual(['Grow'])

    // Matching runs over description text too, not just the element name.
    typeInto('#nn-search', 'monthly logo')
    expect(
      [...document.querySelectorAll('.nn-card .nn-card-head [data-ku-kind=element]')].map(
        (n) => n.textContent,
      ),
    ).toEqual(['Churn'])

    typeInto('#nn-search', 'zzz-no-match')
    expect(document.querySelectorAll('.nn-card')).toHaveLength(0)

    typeInto('#nn-search', '')
    expect(document.querySelectorAll('.nn-card')).toHaveLength(2)
  })
})

describe('nn-console â€” reference rendering', () => {
  const referenceModel = {
    meta: {
      title: 'Videos',
      modelId: 'fiction/dune',
      changesBlueprintVersion: 'V_0-3-0',
      models: [
        {
          id: 'fiction/dune',
          title: 'El mapache fuera de la ley',
          version: 'V_0-1-0',
          sha256: 'aa'.repeat(32),
        },
        { id: 'poetry/intro', title: 'Intro', version: 'V_0-1-0', sha256: 'bb'.repeat(32) },
      ],
    },
    collections: {
      Video: ['poetry/intro', 'fiction/dune'],
    },
    elements: [
      {
        id: 'dune',
        concept: 'Video',
        name: 'El mapache fuera de la ley',
        fields: { sequel: 'poetry/intro' },
        sha256: 'aa'.repeat(32),
      },
    ],
    matrices: [],
  }

  function renderReferenceShell(): void {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const filled = shell
      .replace(
        /(<script type="application\/json" id="nn-schema">)[\s\S]*?(<\/script>)/,
        `$1${JSON.stringify(schemaFixture)}$2`,
      )
      .replace(MODEL_SLOT_RE, `$1${encodeModelSlot(referenceModel)}$2`)
      .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '')
    document.documentElement.innerHTML = filled
  }

  it('shows the target title for an address field while the payload keeps the address', () => {
    renderReferenceShell()
    bootConsole()
    openNavigatorCards(document)

    const link = document.querySelector('.nn-card .nn-field-reference-link') as HTMLAnchorElement
    expect(link).toBeTruthy()
    expect(link.textContent).toBe('Intro')
    expect(link.getAttribute('data-address')).toBe('poetry/intro')
    // The rendered console never rewrites the stored value.
    expect(referenceModel.elements[0].fields.sequel).toBe('poetry/intro')
  })
})

describe('nn-console â€” export gate', () => {
  let downloads: string[]
  let clickSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    renderShell()
    downloads = []
    // The runtime downloads by creating an <a download=...> and clicking it.
    // Capturing the click is the only seam; `downloads` staying empty is what
    // "the gate held" looks like, so every test also asserts the positive case
    // below â€” otherwise a runtime that stopped using an anchor would make this
    // spy silently stop intercepting and the gate tests would pass vacuously.
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      if (this.download) downloads.push(this.download)
    })
    globalThis.URL.createObjectURL = () => 'blob:stub'
    globalThis.URL.revokeObjectURL = () => {}
  })

  afterEach(() => {
    clickSpy.mockRestore()
    localStorage.clear()
  })

  it('refuses to emit a file while nothing is pending', () => {
    bootConsole()

    const trigger = document.querySelector(
      '#nn-navbar-actions [data-nn="export-menu"]',
    ) as HTMLButtonElement
    expect(trigger.textContent).toContain('Nothing to send')
    trigger.dispatchEvent(new Event('click', { bubbles: true }))
    // The menu opens even when nothing is pending — Review stays reachable — but its
    // Send says why it cannot be used and is disabled.
    const sendItem = document.querySelector(
      '#nn-navbar-actions [data-nn-menu="send"]',
    ) as HTMLButtonElement
    expect(sendItem.disabled).toBe(true)
    expect(sendItem.textContent).toContain('Nothing is pending')
    sendItem.dispatchEvent(new Event('click', { bubbles: true }))
    expect(downloads).toEqual([])

    // The review list opens all the same; its own Send is disabled for the same reason.
    const openBtn = (document.getElementById('nn-feedback-open') ||
      document.getElementById('nn-export-open'))!
    openBtn.dispatchEvent(new Event('click', { bubbles: true }))
    const modalSend = (document.querySelector('#nn-feedback-modal [data-nn="send"]') ||
      document.querySelector('#nn-export-modal [data-nn="send"]')) as HTMLButtonElement
    expect(modalSend.disabled).toBe(true)
    modalSend.dispatchEvent(new Event('click', { bubbles: true }))
    expect(downloads).toEqual([])
  })

  it('emits ONE console file carrying the pending drafts, in a single click', async () => {
    localStorage.setItem(
      'nn-console:v4:acme',
      JSON.stringify({
        v: 4,
        modelId: 'acme',
        drafts: [
          {
            id: 'fb-001',
            element_id: 'goal-grow',
            concept: 'Goal',
            element: 'Grow',
            comment: 'Clarify the owner field',
            base_hash: '0123456789abcdef',
            kind: 'comment',
          },
          { id: 'fb-002', kind: 'run_start', procedure: 'Idea Pipeline', params: { idea: 'aaa' } },
        ],
        reviewed: {},
      }),
    )
    const api = bootConsole()
    // A reviewer already named sends in a single click (unnamed consoles prompt first).
    api.setReviewerName('Ana')

    const trigger = document.querySelector(
      '#nn-navbar-actions [data-nn="export-menu"]',
    ) as HTMLButtonElement
    expect(trigger.textContent).toContain('Send 1 change + 1 action')
    trigger.dispatchEvent(new Event('click', { bubbles: true }))
    // The control opens the menu; Send is the first item and is what writes the file.
    const sendItem = document.querySelector(
      '#nn-navbar-actions [data-nn-menu="send"]',
    ) as HTMLButtonElement
    expect(sendItem.disabled).toBe(false)
    sendItem.dispatchEvent(new Event('click', { bubbles: true }))
    // The save encodes the model slot before it writes: wait for the file, not for a
    // fixed tick, so a slow environment cannot make this assertion vacuous.
    for (let i = 0; i < 100 && downloads.length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10))
    }

    expect(downloads).toHaveLength(1)
    expect(downloads[0]).toMatch(/^Acme_console\.html$/)
    // The file is the console itself: both pending kinds live in its nn-drafts slot.
    const drafts = JSON.parse(document.getElementById('nn-drafts')!.textContent || '{}').drafts
    expect(drafts.map((d: any) => d.id)).toEqual(['fb-001', 'fb-002'])
  })

  it('reports the pending count in the modal instructions', () => {
    localStorage.setItem(
      'nn-console:v4:acme',
      JSON.stringify({
        v: 4,
        modelId: 'acme',
        drafts: [
          {
            id: 'fb-001',
            element_id: 'goal-grow',
            concept: 'Goal',
            element: 'Grow',
            kind: 'comment',
            base_hash: '0123456789abcdef',
          },
          {
            id: 'fb-002',
            element_id: 'metric-churn',
            concept: 'Metric',
            element: 'Churn',
            kind: 'comment',
            base_hash: '0123456789abcdef',
          },
        ],
        reviewed: {},
      }),
    )
    bootConsole()

    const openBtn = (document.getElementById('nn-feedback-open') ||
      document.getElementById('nn-export-open'))!
    openBtn.dispatchEvent(new Event('click', { bubbles: true }))

    const modal = (document.getElementById('nn-feedback-modal') ||
      document.getElementById('nn-export-modal'))!
    expect(modal.querySelector('[data-nn="instructions"]')!.textContent).toContain(
      'Review 2 pending item(s)',
    )
    expect(modal.querySelector('[data-nn="send"]')!.textContent).toContain('Send 2 changes')
  })
})
