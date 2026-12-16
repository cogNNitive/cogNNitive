import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

const schema = { concepts: [{ name: 'User' }] }
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('user avatars in the console (#1637)', () => {
  afterEach(() => localStorage.clear())

  it('renders initials with a colour stable for a username', () => {
    const { document } = bootConsole({ model: usersModel(), schema })
    const user = nnConsole.userNamed('lucas')
    const a = nnConsole.renderAvatar(document, user, 24)
    const b = nnConsole.renderAvatar(document, user, 24)
    assert.equal(a.textContent, 'LC')
    assert.ok(a.style.backgroundColor, 'the initials carry a colour')
    assert.equal(a.style.backgroundColor, b.style.backgroundColor)
    assert.notEqual(
      nnConsole.renderAvatar(document, nnConsole.userNamed('ana'), 24).style.backgroundColor,
      a.style.backgroundColor,
      'two usernames get two colours',
    )
  })

  it('renders the embedded image when present', () => {
    const model = usersModel()
    model.elements[1].avatarData = { mime: 'image/png', data: PNG }
    const { document } = bootConsole({ model, schema })
    const img = nnConsole.renderAvatar(document, nnConsole.userNamed('ana'), 24)
    assert.equal(img.tagName, 'IMG')
    assert.equal(img.getAttribute('src'), 'data:image/png;base64,' + PNG)
    assert.equal(img.getAttribute('alt'), 'Ana Ruiz')
  })

  it('shows the chosen user avatar in the header picker', () => {
    const { document } = bootConsole({
      model: usersModel(),
      schema,
      url: 'http://localhost/#user=lucas',
    })
    const avatar = document.querySelector('.nn-reviewer-chip .nn-avatar')
    assert.ok(avatar, 'the header shows the chosen user')
    assert.equal(avatar.textContent, 'LC')
  })

  it('shows no avatar for free text that names no user', () => {
    const { document } = bootConsole({
      model: usersModel(),
      schema,
      before: () => localStorage.setItem('nn_reviewer_name:lab-1234', 'Zoe'),
    })
    assert.equal(document.querySelector('.nn-reviewer-chip .nn-avatar'), null)
  })
})
