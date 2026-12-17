import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, bootConsoleFromShell } from './helpers/console-boot.mjs'

const matricesSubtab = (document) =>
  [...document.querySelectorAll('#nn-tab-navigator .nn-view-subtab')].find((b) =>
    b.textContent.startsWith('Matrices'),
  )

describe('Matrices is a sub-tab of Navigator', () => {
  it('offers the sub-tab and renders the matrices in the Navigator panel', () => {
    const { document } = bootConsole()
    assert.equal(
      document.querySelector('.nn-view-tab[data-tab="matrices"]'),
      null,
      'Matrices has no top-level tab',
    )
    const subtab = matricesSubtab(document)
    assert.ok(subtab, 'the Matrices sub-tab exists when the payload has matrices')
    const panel = document.getElementById('nn-tab-navigator')
    assert.equal(panel.querySelector('.nn-matrix'), null, 'Browse does not draw the matrices')

    subtab.click()
    assert.ok(panel.classList.contains('active'), 'Navigator stays the active panel')
    assert.ok(matricesSubtab(document).classList.contains('active'), 'the sub-tab is lit')
    assert.ok(panel.querySelector('.nn-matrix'), 'matrix is rendered inside the Navigator panel')
  })

  it('renders them from the real artifact shell as well, with no panel of their own', () => {
    const { document } = bootConsoleFromShell()
    assert.equal(document.getElementById('nn-tab-matrices'), null, 'no Matrices panel')
    const subtab = matricesSubtab(document)
    assert.ok(subtab, 'the Matrices sub-tab exists')
    subtab.click()
    const panel = document.getElementById('nn-tab-navigator')
    assert.ok(panel.classList.contains('active'), 'Navigator panel shown')
    assert.ok(panel.querySelector('.nn-matrix'), 'matrix rendered in the visible panel')
  })

  it('hides the sub-tab when there are no matrices', () => {
    const { document } = bootConsole({ model: { elements: [], matrices: [] } })
    assert.equal(matricesSubtab(document), undefined)
  })
})
