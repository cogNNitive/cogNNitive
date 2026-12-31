// @vitest-environment node
//
// Console copy identity: a domaiNN console carries an `nn-origin` slot naming the copy that
// exported it (root, worktree kind, branch, HEAD, uncommitted count). The runtime shows it in
// the header and the info popover, warns when the file is open outside that root, adds it to
// the AI prompt, and keys its draft store by it so two copies never share drafts.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { JSDOM } from 'jsdom'

const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', '..', '..', 'specs', 'bluepriNNts', 'console')
const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
const runtime = createRequire(import.meta.url)(join(consoleDir, 'nn-runtime.js')) as any

const origin = {
  root: 'C:/work/LC_programas-session',
  worktree: 'linked',
  branch: 'session/x',
  head: 'abc1234',
  dirty: 3,
}

function docWith(
  originJson: string | null,
  url = 'file:///C:/work/LC_programas-session/domaiNN_console.html',
) {
  const html =
    originJson === null
      ? shell
      : shell.replace(
          '</body>',
          `<script type="application/json" id="nn-origin">${originJson}</script></body>`,
        )
  return new JSDOM(html, { url }).window.document
}

describe('copy identity helpers', () => {
  it('reads the slot and tolerates a missing or corrupt one', () => {
    expect(runtime.parseOriginSlot(JSON.stringify(origin))).toEqual(origin)
    expect(runtime.parseOriginSlot('')).toBeNull()
    expect(runtime.parseOriginSlot('{not json')).toBeNull()
    expect(runtime.parseOriginSlot('[]')).toBeNull()
    expect(runtime.parseOriginSlot('{"head":"abc1234"}')).toBeNull()
  })

  it('formats the header badge', () => {
    expect(runtime.copyBadgeText(origin)).toBe(
      'linked · LC_programas-session · session/x@abc1234 +3',
    )
    expect(runtime.copyBadgeText({ ...origin, worktree: 'primary', dirty: 0 })).toBe(
      'primary · LC_programas-session · session/x@abc1234',
    )
    expect(runtime.copyBadgeText({ ...origin, branch: null })).toBe(
      'linked · LC_programas-session · detached@abc1234 +3',
    )
    expect(
      runtime.copyBadgeText({
        root: '/srv/d',
        worktree: null,
        branch: null,
        head: null,
        dirty: null,
      }),
    ).toBe('d')
  })

  it('keys the draft store per copy, and leaves the key alone without an origin', () => {
    const base = runtime.draftStoreId('dom-1a2b3c4d', { models: [], view: '' })
    expect(runtime.draftStoreKey(base, null)).toBe(base)
    expect(runtime.draftStoreKey(base, undefined)).toBe(base)
    const a = runtime.draftStoreKey(base, origin)
    const b = runtime.draftStoreKey(base, { ...origin, root: 'C:/work/other' })
    expect(a).toBe(`${base}::copy:C:/work/LC_programas-session`)
    expect(a).not.toBe(b)
    expect(runtime.draftStoreKey(base, { ...origin, head: 'fffffff', dirty: 9 })).toBe(a)
  })
})

describe('opened elsewhere', () => {
  const at = (pathname: string, protocol = 'file:') => ({ protocol, pathname })
  it('is quiet for a console inside its root, on Windows paths', () => {
    expect(
      runtime.openedElsewhere(origin, at('/C:/work/LC_programas-session/domaiNN_console.html')),
    ).toBe(false)
    expect(
      runtime.openedElsewhere(origin, at('/c:/work/LC_programas-session/artifacts/x/y.html')),
    ).toBe(false)
    expect(
      runtime.openedElsewhere(origin, at('/C:/work/LC_programas-session/my%20dir/y.html')),
    ).toBe(false)
  })
  it('warns for another folder, a sibling prefix or another drive', () => {
    expect(runtime.openedElsewhere(origin, at('/C:/work/LC_programas/domaiNN_console.html'))).toBe(
      true,
    )
    expect(
      runtime.openedElsewhere(origin, at('/C:/work/LC_programas-session2/domaiNN_console.html')),
    ).toBe(true)
    expect(
      runtime.openedElsewhere(origin, at('/D:/work/LC_programas-session/domaiNN_console.html')),
    ).toBe(true)
  })
  it('compares POSIX paths case-sensitively', () => {
    const posix = { ...origin, root: '/home/me/dom' }
    expect(runtime.openedElsewhere(posix, at('/home/me/dom/domaiNN_console.html'))).toBe(false)
    expect(runtime.openedElsewhere(posix, at('/home/me/dom/sub/a.html'))).toBe(false)
    expect(runtime.openedElsewhere(posix, at('/home/me/other/domaiNN_console.html'))).toBe(true)
    expect(runtime.openedElsewhere(posix, at('/home/me/Dom/domaiNN_console.html'))).toBe(true)
  })
  it('only checks under file:', () => {
    expect(runtime.openedElsewhere(origin, at('/anything/index.html', 'https:'))).toBe(false)
    expect(runtime.openedElsewhere(null, at('/anything/index.html'))).toBe(false)
  })
})

describe('header, popover and warning', () => {
  it('shows the badge, the About rows and no warning inside the root', () => {
    const doc = docWith(JSON.stringify(origin))
    runtime.renderNavbarIdentity(doc, { title: 'Domain', models: [{ title: 'A' }] })
    const badge = doc.querySelector('.nn-copy-badge')!
    expect(badge.textContent).toBe('linked · LC_programas-session · session/x@abc1234 +3')
    vi.stubGlobal('document', doc)
    ;(doc.querySelector('.nn-navbar-info-btn') as HTMLButtonElement).click()
    const pop = doc.querySelector('.nn-about-dialog')!.textContent!
    vi.unstubAllGlobals()
    for (const piece of ['C:/work/LC_programas-session', 'linked', 'session/x', 'abc1234', '3']) {
      expect(pop).toContain(piece)
    }
    expect(doc.querySelector('.nn-copy-warning')).toBeNull()
  })

  it('warns, visibly, when the file is open from another folder', () => {
    const doc = docWith(JSON.stringify(origin), 'file:///C:/elsewhere/domaiNN_console.html')
    runtime.renderNavbarIdentity(doc, { title: 'Domain', models: [{ title: 'A' }] })
    const warning = doc.querySelector('.nn-copy-warning')!
    expect(warning.getAttribute('role')).toBe('alert')
    expect(warning.textContent).toContain('C:/work/LC_programas-session')
    expect(warning.textContent).toContain('another folder')
  })

  it('renders nothing without a slot, and treats a hostile path as text', () => {
    const none = docWith(null)
    runtime.renderNavbarIdentity(none, { title: 'Domain', models: [] })
    expect(none.querySelector('.nn-copy-badge')).toBeNull()
    expect(none.querySelector('.nn-copy-warning')).toBeNull()
    const hostile = docWith(
      JSON.stringify({ ...origin, root: '/x/<img src=x onerror=alert(1)>' }),
      'file:///y/domaiNN_console.html',
    )
    runtime.renderNavbarIdentity(hostile, { title: 'Domain', models: [{ title: 'A' }] })
    expect(hostile.querySelector('img')).toBeNull()
  })
})

describe('AI prompt', () => {
  const state = (o: unknown) => ({
    meta: { domainId: 'dom-1a2b3c4d', models: [] },
    modelTitle: 'Domain',
    elements: [],
    store: { drafts: () => [] },
    origin: o,
  })
  it('names the copy in the Console Scope block when an origin exists', () => {
    const text: string = runtime.composeAgentPrompt(state(origin))
    expect(text).toContain('Console Copy')
    expect(text).toContain('C:/work/LC_programas-session')
    expect(text).toContain('session/x@abc1234')
  })
  it('is unchanged without an origin', () => {
    expect(runtime.composeAgentPrompt(state(null))).not.toContain('Console Copy')
  })
})
