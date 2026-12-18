// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { installDialogStub } from './helpers/dialog-stub'

/**
 * C4 — the `nn-citation-dialog` in `nn-runtime.js`. jsdom does not
 * implement `HTMLDialogElement.showModal`, so `installDialogStub` adds it.
 */

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const runtimePath = join(consoleDir, 'nn-runtime.js')
const uiKitPath = join(consoleDir, 'ui-kit.js')
const nodeRequire = createRequire(import.meta.url)

type ResolvedCitation = {
  path: string
  href?: string
  anchor?: string
  exists: boolean
  origin?: 'agent' | 'human' | 'reviewer' | 'document'
  author?: string
  excerpt?: string
  truncated?: boolean
  sha256?: string
  version?: string
  error?: string
  unchecked?: boolean
  changeId?: string
}

interface RuntimeApi {
  renderCitationDialog: (
    doc: Document,
    fieldName: string,
    entries: ResolvedCitation[],
    subject?: string,
  ) => void
}

interface UiKitApi {
  icon: (name: string, size?: number, cls?: string) => string
  citationOfEvidence?: (src: unknown, field: string, changeId?: string) => Record<string, unknown>
}

function loadRuntime(): RuntimeApi {
  return nodeRequire(runtimePath) as RuntimeApi
}

function loadKit(): UiKitApi {
  return nodeRequire(uiKitPath) as UiKitApi
}

describe('nnUI.icon citation entries', () => {
  it('returns non-empty markup for every citation icon name', () => {
    const ui = loadKit()
    for (const name of [
      'cite-agent',
      'cite-human',
      'cite-reviewer',
      'cite-document',
      'cite-error',
    ]) {
      const svg = ui.icon(name, 14)
      expect(svg).toContain('<svg')
      expect(svg).toContain('nn-icon')
    }
  })

  it('keeps the human icon visually distinct from the agent and document icons', () => {
    const ui = loadKit()
    const human = ui.icon('cite-human', 14)
    const agent = ui.icon('cite-agent', 14)
    const doc = ui.icon('cite-document', 14)
    expect(human).not.toBe(agent)
    expect(human).not.toBe(doc)
  })
})

describe('nn-runtime.js — renderCitationDialog', () => {
  beforeEach(() => {
    installDialogStub()
    document.documentElement.innerHTML = '<body></body>'
  })

  it('creates #nn-citation-dialog and appends it to body when the shell lacks it', () => {
    expect(document.getElementById('nn-citation-dialog')).toBeNull()
    const api = loadRuntime()

    api.renderCitationDialog(document, 'sources', [
      { path: 'sources/a.md', exists: true, origin: 'document' },
    ])

    const dialog = document.getElementById('nn-citation-dialog')
    expect(dialog).not.toBeNull()
    expect(dialog!.parentElement).toBe(document.body)
  })

  it('opens via showModal() and shows path and anchor, with no excerpt block', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'sources', [
      {
        path: 'sources/import/conversations/s1_source.md',
        anchor: 'nn-agent-modification--update-field',
        exists: true,
        origin: 'agent',
        author: 'ClaudeCode',
      },
    ])

    const dialog = document.getElementById('nn-citation-dialog') as HTMLDialogElement
    expect(dialog.open).toBe(true)
    const text = dialog.textContent ?? ''
    expect(text).toContain('sources/import/conversations/s1_source.md')
    expect(text).toContain('nn-agent-modification--update-field')
    expect(document.querySelectorAll('.nn-cite-excerpt')).toHaveLength(0)
  })

  describe('a citation offers a copy-prompt instead of an excerpt', () => {
    const copied: string[] = []
    beforeEach(() => {
      copied.length = 0
      Object.defineProperty(window.navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (t: string) => {
            copied.push(t)
            return Promise.resolve()
          },
        },
      })
    })

    it('names the path, the anchor and the change, and suggests resolve_sources', () => {
      loadRuntime().renderCitationDialog(document, 'evidence', [
        {
          path: 'sources/data.csv',
          anchor: 'row-7',
          origin: 'document',
          unchecked: true,
          changeId: 'c-42',
        },
      ])
      const button = document.querySelector('.nn-cite-copy') as HTMLButtonElement | null
      expect(button, 'the dialog has a copy-prompt action').not.toBeNull()
      button!.click()
      expect(copied).toHaveLength(1)
      expect(copied[0]).toContain('sources/data.csv')
      expect(copied[0]).toContain('row-7')
      expect(copied[0]).toContain('c-42')
      expect(copied[0]).toContain('resolve_sources')
    })

    it('names the element when the citation belongs to an element', () => {
      loadRuntime().renderCitationDialog(
        document,
        'sources',
        [{ path: 'sources/brief.md', anchor: 'overview', exists: true, origin: 'document' }],
        'Enterprise Plan',
      )
      const button = document.querySelector('.nn-cite-copy') as HTMLButtonElement | null
      expect(button).not.toBeNull()
      button!.click()
      expect(copied[0]).toContain('sources/brief.md')
      expect(copied[0]).toContain('overview')
      expect(copied[0]).toContain('Enterprise Plan')
    })

    it('offers no copy action for the decision and unknown evidence tokens', () => {
      loadRuntime().renderCitationDialog(document, 'evidence', [
        { path: 'decision', exists: true, origin: 'human' },
        { path: 'unknown', exists: true, origin: 'document' },
      ])
      expect(document.querySelectorAll('.nn-cite-copy')).toHaveLength(0)
    })
  })

  it('splits a raw ledger evidence into path and anchor without claiming it exists', () => {
    const fn = loadKit().citationOfEvidence
    expect(typeof fn, 'nnUI.citationOfEvidence is exported').toBe('function')
    const got = fn!('sources/x.csv@row-id', 'evidence', 'c-1')
    expect(got).toMatchObject({
      path: 'sources/x.csv',
      anchor: 'row-id',
      field: 'evidence',
      origin: 'document',
      unchecked: true,
      changeId: 'c-1',
    })
    expect('exists' in got).toBe(false)
    expect(fn!('sources/y.md', 'evidence')).toMatchObject({ path: 'sources/y.md' })
    expect('anchor' in fn!('sources/y.md', 'evidence')).toBe(false)
    expect(fn!('sources/y.md@## Overview', 'evidence')).toMatchObject({ anchor: '## Overview' })
    expect(fn!('decision', 'evidence')).toMatchObject({ path: 'decision', origin: 'human' })
  })

  it('omits the author line and shows no generic "Reviewer" placeholder when author is absent', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'sources', [
      {
        path: 'sources/import/conversations/r1_feedback.md',
        exists: true,
        origin: 'reviewer',
      },
    ])

    const tag = document.querySelector('[data-ku-kind="source"]')!
    expect(tag.getAttribute('data-ku-home')).toBe('source')
    expect(tag.textContent).toContain('Reviewer feedback')
    expect(tag.textContent).not.toMatch(/·\s*\w/) // no "· <name>" suffix
    expect(document.body.textContent).not.toContain('Reviewer:')
  })

  it('shows the error message and renders no empty placeholders for omitted excerpt/sha256/version', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'sources', [
      {
        path: 'sources/dangling.md',
        exists: false,
        origin: 'document',
        error: 'DANGLING_FILE',
      },
    ])

    const text = document.getElementById('nn-citation-dialog')!.textContent ?? ''
    expect(text).toContain('DANGLING_FILE')
    expect(document.querySelectorAll('.nn-cite-excerpt')).toHaveLength(0)
    // No dt/dd pair should render an empty dd for a field that was never set.
    const dds = [...document.querySelectorAll('.nn-ref-fields dd')]
    dds.forEach((dd) => expect(dd.textContent?.trim()).not.toBe(''))
  })

  it('renders an "Open original" link when the resolved entry carries an href', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'evidence', [
      {
        path: 'sources/import/report.md',
        href: 'sources/import/report.md',
        anchor: 'Findings',
        exists: true,
        origin: 'document',
        excerpt: 'A finding.',
      },
    ])

    const link = document.querySelector('a.nn-cite-open')
    expect(link).not.toBeNull()
    expect(link!.textContent).toContain('Open original')
    expect(link!.getAttribute('href')).toContain('sources/import/report.md')
  })

  it('renders a literal "decision" evidence entry honestly, with no Open original link', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'evidence', [
      { path: 'decision', exists: true, origin: 'human' },
    ])

    const text = document.getElementById('nn-citation-dialog')!.textContent ?? ''
    expect(text).toContain('decision')
    expect(document.querySelectorAll('a.nn-cite-open')).toHaveLength(0)
  })

  it('all citation text renders through textContent: an <img onerror> payload in a path stays inert', () => {
    const api = loadRuntime()
    api.renderCitationDialog(document, 'sources', [
      {
        path: '<img src=x onerror="window.__pwned = true">',
        anchor: '<img src=y onerror="window.__pwned = true">',
        exists: true,
        origin: 'document',
      },
    ])

    expect((window as unknown as { __pwned?: boolean }).__pwned).toBeUndefined()
    expect(document.querySelectorAll('#nn-citation-dialog img')).toHaveLength(0)
    expect(document.getElementById('nn-citation-dialog')!.textContent).toContain(
      '<img src=x onerror=',
    )
  })
})
