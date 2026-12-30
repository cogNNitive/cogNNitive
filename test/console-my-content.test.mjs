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

export function myContentModel(
  stewards = { lucas: ['projects@phase-1'], ana: ['innovation'] },
  extra = [],
) {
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
      ...extra,
      ...users,
    ],
    changes: [],
  }
}

// What Navigator lists as matching knowledge units; its root only counts them.
const cardIds = (document) =>
  [
    ...new Set(
      [...document.querySelectorAll('#nn-tab-navigator [data-navigator-member]')].map((c) =>
        c.getAttribute('data-navigator-member'),
      ),
    ),
  ].sort()
const rootCount = (document) => {
  const fromGuide = /(\d+) knowledge units/.exec(
    document.querySelector('#nn-tab-navigator').textContent,
  )?.[1]
  if (fromGuide) return fromGuide
  const pill = document.querySelector('[data-nn-filter-count]')
  return pill?.textContent?.match(/(\d+)/)?.[1]
}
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
    assert.equal(rootCount(noUser), '10', 'every element is in scope')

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
    assert.equal(rootCount(document), '10', 'all elements visible before toggling')

    toggle.click()
    assert.equal(toggleOf(document).getAttribute('aria-pressed'), 'true')
    assert.match(searchOf(document).value, /steward:lucas/)
    assert.match(searchOf(document).value, /author:lucas/)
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
    assert.equal(rootCount(document), '10', 'every element is shown again')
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
    assert.equal(rootCount(second.document), '10')
  })

  it('#user=lucas&mine=1 boots with it on', () => {
    const { document } = bootConsole({
      model: myContentModel(),
      schema,
      url: 'http://localhost/#explorer&user=lucas&mine=1',
    })
    assert.equal(toggleOf(document).getAttribute('aria-pressed'), 'true')
    assert.match(searchOf(document).value, /steward:lucas/)
    assert.match(searchOf(document).value, /author:lucas/)
    assert.ok(document.querySelector('[data-nn-my-content-banner]'))
    assert.deepEqual(cardIds(document), lucasMine)
  })
})

function changeEl(slug, fields) {
  return element('changes', slug, 'Change', `${fields.op || 'comment'} ${fields.target || ''}`, {
    fields: { op: 'comment', ...fields },
  })
}

function runEl(id, terminal) {
  return {
    ...element('runs/' + id, id, 'Procedure Run', `Run ${id}`, {
      fields: { status: terminal ? 'completed' : 'open' },
    }),
    lifecycle: { field: 'status', value: terminal ? 'completed' : 'open', terminal },
  }
}

function pendingIds(model, username) {
  bootConsole({ model, schema })
  return nnConsole
    .filterElements(model.elements, `pending:${username}`, { schema })
    .map((e) => e.id)
    .sort()
}

describe('pending for me (#1637)', () => {
  afterEach(() => {
    try {
      localStorage.clear()
    } catch {
      /* sandboxed */
    }
  })

  it('a proposed change in my area is pending for me', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      changeEl('c-pending', {
        status: 'proposed',
        target: 'projects@phase-1',
        author: 'agent',
      }),
    ])
    assert.ok(pendingIds(model, 'lucas').includes('changes@c-pending'))
  })

  it('an add_model change for a new document of a stewarded bluepriNNt is pending for its steward', () => {
    const model = myContentModel({ lucas: ['blueprint:innovation'], ana: ['projects@phase-1'] }, [
      changeEl('c-new-model', {
        op: 'add_model',
        status: 'proposed',
        target: 'innovation_2026',
        blueprint_name: 'innovation',
        author: 'agent',
      }),
    ])
    assert.ok(pendingIds(model, 'lucas').includes('changes@c-new-model'))
    assert.equal(pendingIds(model, 'ana').includes('changes@c-new-model'), false)
  })

  it('an applied change is not', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      changeEl('c-applied', {
        status: 'applied',
        target: 'projects@phase-1',
        author: 'agent',
      }),
    ])
    assert.equal(pendingIds(model, 'lucas').includes('changes@c-applied'), false)
  })

  it('an open run I acted in is pending, a completed one is not', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      runEl('r1', false),
      runEl('r2', true),
      changeEl('c-r1', {
        status: 'applied',
        target: 'projects@phase-1',
        author: 'lucas',
        run: 'r1@draft',
      }),
      changeEl('c-r2', {
        status: 'applied',
        target: 'projects@phase-1',
        author: 'lucas',
        run: 'r2@draft',
      }),
    ])
    const ids = pendingIds(model, 'lucas')
    assert.ok(ids.includes('runs/r1@r1'), 'open run acted in is pending')
    assert.equal(ids.includes('runs/r2@r2'), false, 'completed run is not pending')
  })

  it('a run with two actors is pending for both', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      runEl('r3', false),
      changeEl('c-r3-lucas', {
        status: 'applied',
        target: 'projects@phase-1',
        author: 'lucas',
        run: 'r3@draft',
      }),
      changeEl('c-r3-ana', {
        status: 'applied',
        target: 'innovation@program-1',
        author: 'ana',
        run: 'r3@review',
      }),
    ])
    assert.ok(pendingIds(model, 'lucas').includes('runs/r3@r3'))
    assert.ok(pendingIds(model, 'ana').includes('runs/r3@r3'))
  })

  it('a change I authored with no run context marks no run as mine', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      runEl('r4', false),
      changeEl('c-no-run', {
        status: 'applied',
        target: 'innovation@program-1',
        author: 'lucas',
      }),
    ])
    const ids = pendingIds(model, 'lucas')
    assert.equal(ids.includes('runs/r4@r4'), false)
  })

  it('an export without changes reports no history', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      runEl('r5', false),
    ])
    // Drop every Change element: an export with no changesets.
    model.elements = model.elements.filter((e) => e.concept !== 'Change')
    const { document, dom } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&user=lucas',
    })
    const search = searchOf(document)
    search.value = 'pending:lucas'
    search.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    assert.equal(cardIds(document).length, 0, 'no run is guessed pending')
    const note = document.querySelector('[data-nn-pending-no-history]')
    assert.ok(note, 'the view says the export carries no change history')
    assert.match(note.textContent, /no changes|no history/i)
  })

  it('My content ORs pending work in', () => {
    const model = myContentModel({ lucas: ['projects@phase-1'], ana: ['innovation'] }, [
      runEl('r6', false),
      changeEl('c-agent-area', {
        status: 'proposed',
        target: 'projects@phase-1',
        author: 'agent',
      }),
      changeEl('c-lucas-run', {
        status: 'applied',
        target: 'innovation@program-1',
        author: 'lucas',
        run: 'r6@draft',
      }),
    ])
    const { document } = bootConsole({
      model,
      schema,
      url: 'http://localhost/#explorer&user=lucas',
    })
    toggleOf(document).click()
    assert.match(searchOf(document).value, /pending:lucas/)
    const shown = cardIds(document)
    assert.ok(shown.includes('changes@c-agent-area'), 'proposed change in my area')
    assert.ok(shown.includes('runs/r6@r6'), 'open run I acted in')
  })
})
