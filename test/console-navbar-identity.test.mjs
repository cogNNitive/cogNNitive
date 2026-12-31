import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsoleFromShell, nnConsole } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

// Booted from the REAL artifact shell: #nn-feedback-banner is hidden there by nn-ui.css
// (display: none !important), so the identity a person can see lives in the navbar.
const schema = { concepts: [{ name: 'User' }] }
const control = (doc) => doc.querySelector('#nn-navbar-actions [data-nn="navbar-identity"]')

describe('the chosen user is visible top right (#1637)', () => {
  afterEach(() => localStorage.clear())

  it('shows the identity control in the navbar, outside the hidden banner', () => {
    const { document } = bootConsoleFromShell({
      model: usersModel(),
      schema,
      url: 'http://localhost/#user=lucas',
    })
    const box = control(document)
    assert.ok(box, 'the navbar carries the identity control')
    assert.equal(box.closest('#nn-feedback-banner'), null, 'never inside the hidden banner')
    assert.equal(box.querySelector('.nn-avatar').textContent, 'LC')
    const input = box.querySelector('input')
    assert.equal(input.value, 'lucas')
    assert.equal(input.getAttribute('list'), 'nn-users-list')
  })

  it('is empty by default, with no avatar', () => {
    const { document } = bootConsoleFromShell({ model: usersModel(), schema })
    const box = control(document)
    assert.ok(box)
    assert.equal(box.querySelector('input').value, '')
    assert.equal(box.querySelector('.nn-avatar'), null)
  })

  it('choosing a user there stores the identity and shows the avatar', () => {
    const { document } = bootConsoleFromShell({ model: usersModel(), schema })
    const input = control(document).querySelector('input')
    input.value = 'ana'
    input.dispatchEvent(new document.defaultView.Event('change'))
    assert.equal(nnConsole.getReviewerName(), 'ana')
    assert.equal(control(document).querySelector('.nn-avatar').textContent, 'AR')
  })

  it('a domaiNN without users still lets the person give a name', () => {
    const { document } = bootConsoleFromShell()
    const input = control(document).querySelector('input')
    assert.equal(input.getAttribute('list'), null, 'there is nobody to pick from')
    assert.equal(input.placeholder, 'Who are you?')
  })
})
