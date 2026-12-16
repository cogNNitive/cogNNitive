import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'

export function usersModel(domainId = 'lab-1234', extra = []) {
  return {
    meta: { title: 'Users Lab', modelId: 'users', modelVersion: 'V_0-1-0', domainId },
    elements: [
      {
        id: 'lucas',
        slug: 'lucas',
        concept: 'User',
        name: 'Lucas Cervera',
        modelId: 'users',
        blueprint: 'users',
        fields: { role: 'admin', steward_of: ['blueprint:innovation'] },
        hash: '0123456789abcdef',
      },
      {
        id: 'ana',
        slug: 'ana',
        concept: 'User',
        name: 'Ana Ruiz',
        modelId: 'users',
        blueprint: 'users',
        fields: { role: 'member' },
        hash: '0123456789abcdef',
      },
      ...extra,
    ],
    matrices: [],
  }
}

const schema = { concepts: [{ name: 'User' }] }
const header = (doc) => doc.querySelector('.nn-reviewer-chip input')
const options = (doc) =>
  [...doc.querySelectorAll('#nn-users-list option')].map((o) => o.getAttribute('value')).sort()

describe('reviewer picker offers the domaiNN users (#1637)', () => {
  afterEach(() => {
    try {
      localStorage.clear()
    } catch {
      /* the sandboxed case throws on purpose */
    }
  })

  it('lists the domaiNN users in the reviewer field and still accepts free text', () => {
    const { document } = bootConsole({ model: usersModel(), schema })
    assert.deepEqual(options(document), ['ana', 'lucas'])
    assert.equal(header(document).getAttribute('list'), 'nn-users-list')
    nnConsole.setReviewerName('Zoe Free')
    assert.equal(nnConsole.getReviewerName(), 'Zoe Free')
  })

  it('keeps the field empty when no user is chosen', () => {
    const { document } = bootConsole({ model: usersModel(), schema })
    assert.equal(header(document).value, '')
    assert.equal(document.querySelector('[data-nn="reviewer-prompt"]'), null, 'no prompt on open')
  })

  it('#user= fills the field and wins over the remembered identity', () => {
    const { document } = bootConsole({
      model: usersModel(),
      schema,
      url: 'http://localhost/#navigator&user=lucas',
      before: () => localStorage.setItem('nn_reviewer_name:lab-1234', 'ana'),
    })
    assert.equal(nnConsole.getReviewerName(), 'lucas')
    assert.equal(header(document).value, 'lucas')
  })

  it('stores the name per domaiNN, shared by the scoped consoles of one domaiNN', () => {
    bootConsole({ model: usersModel('lab-1234'), schema })
    nnConsole.setReviewerName('ana')
    assert.equal(localStorage.getItem('nn_reviewer_name:lab-1234'), 'ana')
    const seeded = () => localStorage.setItem('nn_reviewer_name:lab-1234', 'ana')
    bootConsole({ model: usersModel('other-9999'), schema, before: seeded })
    assert.equal(nnConsole.getReviewerName(), 'reviewer', 'another domaiNN starts empty')
    bootConsole({ model: usersModel('lab-1234::scope:abcd1234'), schema, before: seeded })
    assert.equal(nnConsole.getReviewerName(), 'ana', 'a scoped console shares the identity')
  })

  it('never offers a reserved username', () => {
    const reserved = {
      id: 'reviewer',
      slug: 'reviewer',
      concept: 'User',
      name: 'Reviewer',
      modelId: 'users',
      fields: {},
      hash: '0123456789abcdef',
    }
    const { document } = bootConsole({ model: usersModel('lab-1234', [reserved]), schema })
    assert.deepEqual(options(document), ['ana', 'lucas'])
  })

  it('with no users document the field behaves as today', () => {
    const { document } = bootConsole()
    assert.equal(header(document).getAttribute('list'), null)
    assert.deepEqual(options(document), [])
    nnConsole.setReviewerName('Ana')
    assert.equal(
      localStorage.getItem('nn_reviewer_name'),
      'Ana',
      'a console without domainId keeps the bare key',
    )
  })

  it('falls back to memory when storage throws', () => {
    bootConsole({ model: usersModel(), schema, sandboxedStorage: true })
    nnConsole.setReviewerName('ana')
    assert.equal(nnConsole.getReviewerName(), 'ana')
  })
})
