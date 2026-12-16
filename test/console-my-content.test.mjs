import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

const schema = {
  concepts: [
    { name: 'User' },
    { name: 'Change' },
    { name: 'Program' },
    { name: 'Initiative' },
    { name: 'Phase' },
    { name: 'Milestone' },
    { name: 'Task' },
  ],
}

function element(modelId, slug, concept, name, extra = {}) {
  return {
    id: `${modelId}@${slug}`,
    slug,
    concept,
    name,
    modelId,
    blueprint: extra.blueprint || modelId,
    fields: extra.fields || {},
    hash: '0123456789abcdef',
    ...(extra.parentSlug ? { parentSlug: extra.parentSlug } : {}),
  }
}

export function myContentModel(stewards = { lucas: ['projects@phase-1'], ana: ['innovation'] }) {
  const users = usersModel().elements.map((u) => ({
    ...u,
    fields: { ...u.fields, steward_of: stewards[u.slug] || [] },
  }))
  return {
    meta: {
      title: 'Brightwater',
      modelId: 'brightwater',
      domainId: 'brightwater-1234',
      changesBlueprintVersion: 'V_0-1-0',
      models: [
        { id: 'projects', title: 'Projects', blueprint: 'projects', family: 'projects' },
        { id: 'innovation', title: 'Innovation', blueprint: 'innovation', family: 'innovation' },
        { id: 'changes', title: 'Changes', blueprint: 'changes', family: 'changes' },
        { id: 'users', title: 'Users', blueprint: 'users', family: 'users' },
      ],
    },
    elements: [
      element('projects', 'phase-1', 'Phase', 'Phase Discovery'),
      element('projects', 'milestone-1', 'Milestone', 'Milestone Kickoff', {
        parentSlug: 'phase-1',
      }),
      element('projects', 'task-1', 'Task', 'Task Root'),
      element('innovation', 'program-1', 'Program', 'Program Brightwater'),
      element('innovation', 'initiative-1', 'Initiative', 'Initiative Coastal'),
      element('changes', 'c-lucas', 'Change', 'comment projects@phase-1', {
        fields: { op: 'comment', target: 'projects@phase-1', author: 'LUCAS' },
      }),
      element('changes', 'c-chat', 'Change', 'comment projects@milestone-1', {
        fields: { op: 'comment', target: 'projects@milestone-1', author: 'chat:lucas' },
      }),
      element('changes', 'c-ana', 'Change', 'comment innovation@program-1', {
        fields: { op: 'comment', target: 'innovation@program-1', author: 'ana' },
      }),
      ...users,
    ],
    changes: [],
  }
}

const cardIds = (document) =>
  [...document.querySelectorAll('#nn-content [data-nn-component="element-card"]')]
    .map((c) => c.getAttribute('data-element-id'))
    .sort()
const toggleOf = (document) => document.querySelector('[data-nn-my-content-toggle]')
const searchOf = (document) => document.getElementById('nn-search')
const lucasMine = ['changes@c-chat', 'changes@c-lucas', 'projects@milestone-1', 'projects@phase-1']

describe('My content filter (#1637)', () => {
  afterEach(() => {
    try {
      localStorage.clear()
    } catch {
      /* sandboxed */
    }
  })

  it('hides the toggle with no user', () => {
    const { document: noUser } = bootConsole({ model: myContentModel(), schema })
    assert.equal(toggleOf(noUser), null, 'no chosen user: no My content toggle')
    assert.match(cardIds(noUser).join(','), /projects@phase-1/)

    const { document: freeText } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=zoe',
    })
    assert.equal(toggleOf(freeText), null, 'free text is not a domaiNN user: no toggle')

    const { document: noUsers } = bootConsole({ model: myContentModel({}), schema })
    assert.equal(toggleOf(noUsers), null, 'a domaiNN without users shows no toggle')
  })

  it('toggle on narrows to stewarded or authored elements', () => {
    const { document } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=lucas',
    })
    const toggle = toggleOf(document)
    assert.ok(toggle, 'toggle rendered for a chosen user')
    assert.equal(toggle.getAttribute('aria-pressed'), 'false')
    assert.equal(cardIds(document).length, 10, 'all elements visible before toggling')

    toggle.click()
    assert.equal(toggleOf(document).getAttribute('aria-pressed'), 'true')
    assert.match(searchOf(document).value, /\(steward:lucas OR author:lucas\)/)
    assert.deepEqual(cardIds(document), lucasMine)
  })

  it('banner shows and Show all clears it', () => {
    const { document } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=lucas',
    })
    toggleOf(document).click()
    const banner = document.querySelector('[data-nn-my-content-banner]')
    assert.ok(banner, 'banner is visible while My content is on')
    assert.match(banner.textContent, /Showing only your content/)
    const showAll = banner.querySelector('[data-nn-my-content-show-all]')
    assert.ok(showAll)
    assert.equal(showAll.textContent.trim(), 'Show all')

    showAll.click()
    assert.equal(document.querySelector('[data-nn-my-content-banner]'), null, 'banner gone')
    assert.equal(toggleOf(document).getAttribute('aria-pressed'), 'false')
    assert.equal(searchOf(document).value, '', 'the My content atom is removed')
    assert.equal(cardIds(document).length, 10, 'every element is shown again')
  })

  it('search reports results hidden by My content', () => {
    const { document } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=lucas',
    })
    toggleOf(document).click()
    assert.equal(cardIds(document).length, lucasMine.length)
    const hidden = document.querySelector('[data-nn-my-content-hidden]')
    assert.ok(hidden, 'hidden-result count reported while My content is on')
    assert.equal(hidden.getAttribute('data-count'), '6')
    assert.match(hidden.textContent, /6\b.*hidden/i)
  })

  it('does not persist across boots', () => {
    const url = 'http://localhost/#explorer&user=lucas'
    const first = bootConsole({ model: myContentModel(), schema, url })
    toggleOf(first.document).click()
    assert.equal(toggleOf(first.document).getAttribute('aria-pressed'), 'true')
    assert.equal(toggleOf(first.document).getAttribute('data-persisted'), null)
    const mineOn = Object.keys(localStorage).filter((k) => /mine|my.?content/i.test(k))
    assert.deepEqual(mineOn, [], 'My content writes nothing to localStorage')

    const second = bootConsole({ model: myContentModel(), schema, url })
    assert.equal(toggleOf(second.document).getAttribute('aria-pressed'), 'false')
    assert.equal(second.document.querySelector('[data-nn-my-content-banner]'), null)
    assert.equal(cardIds(second.document).length, 10)
  })

  it('#user=lucas&mine=1 boots with it on', () => {
    const { document } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=lucas&mine=1',
    })
    assert.equal(toggleOf(document).getAttribute('aria-pressed'), 'true')
    assert.match(searchOf(document).value, /\(steward:lucas OR author:lucas\)/)
    assert.ok(document.querySelector('[data-nn-my-content-banner]'))
    assert.deepEqual(cardIds(document), lucasMine)
  })
})
