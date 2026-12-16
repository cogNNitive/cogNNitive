import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

const schema = {
  concepts: [
    { name: 'User' },
    { name: 'Program' },
    { name: 'Person' },
    { name: 'Initiative' },
    { name: 'Phase' },
    { name: 'Milestone' },
    { name: 'Task' },
    {
      name: 'Stakeholder',
      storage: { mode: 'distributed', placement: 'stakeholders/{slug}/' },
      declaredBy: { family: 'stakeholders-blueprint', version: 'V_0-1-0' },
    },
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
    ...(extra.relations ? { relations: extra.relations } : {}),
  }
}

function fixtureElements() {
  return [
    element('innovation', 'program-1', 'Program', 'Brightwater Program'),
    element('innovation', 'person-1', 'Person', 'Maya Person'),
    element('innovation', 'initiative-1', 'Initiative', 'Coastal Initiative', {
      relations: [{ field: 'program', target: 'innovation@program-1' }],
    }),
    element('projects', 'phase-1', 'Phase', 'Discovery Phase'),
    element('projects', 'milestone-1', 'Milestone', 'Milestone One', {
      parentSlug: 'phase-1',
    }),
    element('projects', 'task-1', 'Task', 'Root Task'),
    element('stakeholders/acme', 'acme', 'Stakeholder', 'Acme', {
      blueprint: 'stakeholders',
    }),
  ]
}

function modelWith(stewardsByUser = {}) {
  const users = usersModel().elements.map((u) => ({
    ...u,
    fields: { ...u.fields, steward_of: stewardsByUser[u.slug] || [] },
  }))
  return {
    meta: {
      title: 'Brightwater',
      modelId: 'brightwater',
      domainId: 'brightwater-1234',
      changesBlueprintVersion: 'V_0-1-0',
      models: [
        { id: 'innovation', title: 'Innovation', blueprint: 'innovation', family: 'innovation' },
        { id: 'projects', title: 'Projects', blueprint: 'projects', family: 'projects' },
        {
          id: 'stakeholders/acme',
          title: 'Acme',
          blueprint: 'stakeholders',
          family: 'stakeholders',
          storage: { kind: 'instance', concept: 'Stakeholder', slug: 'acme' },
        },
      ],
    },
    elements: [...fixtureElements(), ...users],
    changes: [],
  }
}

function boot(stewardsByUser) {
  const model = modelWith(stewardsByUser)
  const booted = bootConsole({ model, schema })
  const users = nnConsole
    .usersOf(model.elements)
    .filter((u) => ['lucas', 'ana'].includes(u.username))
  return { model, booted, users, payload: { meta: model.meta, elements: model.elements, schema } }
}

const byId = (model, id) => model.elements.find((e) => e.id === id)

describe('stewardship over containment (#1637)', () => {
  afterEach(() => {
    try {
      localStorage.clear()
    } catch {
      /* sandboxed */
    }
  })

  it('an element inherits the steward of its nearest ancestor', () => {
    const { model, users } = boot({ lucas: ['projects@phase-1'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@milestone-1'), users), ['lucas'])
  })

  it("a direct declaration beats an ancestor's", () => {
    const { model, users } = boot({
      lucas: ['projects@phase-1'],
      ana: ['projects@milestone-1'],
    })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@milestone-1'), users), ['ana'])
  })

  it('a model-level declaration covers every element of the model', () => {
    const { model, users } = boot({ ana: ['projects'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@phase-1'), users), ['ana'])
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@task-1'), users), ['ana'])
  })

  it('a blueprint:<name> declaration covers every model of that bluepriNNt, including one added after the declaration', () => {
    const { model, users, payload } = boot({ ana: ['blueprint:projects'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@phase-1'), users), ['ana'])
    assert.deepEqual(nnConsole.stewardsOfAddress('projects@phase-new', users, payload), ['ana'])
  })

  it('a phase steward covers its milestones but not the tasks beside it', () => {
    const { model, users } = boot({ lucas: ['projects@phase-1'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@milestone-1'), users), ['lucas'])
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@task-1'), users), [])
  })

  it('a program steward covers no initiative linked only by a matrix', () => {
    const { model, users } = boot({ lucas: ['innovation@program-1'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'innovation@initiative-1'), users), [])
  })

  it('blueprint:stakeholders covers a stakeholder instance added later', () => {
    const { model, users, payload } = boot({ ana: ['blueprint:stakeholders'] })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'stakeholders/acme@acme'), users), ['ana'])
    assert.deepEqual(nnConsole.stewardsOfAddress('stakeholders/new-one', users, payload), ['ana'])
  })

  it("an add_element change targeting a new element resolves to its parent's steward", () => {
    const { users, payload } = boot({ lucas: ['projects@phase-1'] })
    assert.deepEqual(nnConsole.stewardsOfAddress('projects@phase-1/NewMilestone', users, payload), [
      'lucas',
    ])
  })

  it('an add_model change for a new instance resolves to the bluepriNNt steward', () => {
    const { users, payload } = boot({ ana: ['blueprint:stakeholders'] })
    assert.deepEqual(nnConsole.stewardsOfAddress('stakeholders/new-one', users, payload), ['ana'])
    assert.deepEqual(nnConsole.stewardsOfAddress('new-one', users, payload), ['ana'])
  })

  it('two users on one node are both stewards', () => {
    const { model, users } = boot({
      lucas: ['projects@phase-1'],
      ana: ['projects@phase-1'],
    })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@phase-1'), users).sort(), [
      'ana',
      'lucas',
    ])
  })

  it('a steward_of address that resolves to nothing is ignored', () => {
    const { model, users, payload } = boot({
      lucas: ['projects@does-not-exist'],
      ana: ['projects@phase-1'],
    })
    assert.deepEqual(nnConsole.stewardsOf(byId(model, 'projects@milestone-1'), users), ['ana'])
    assert.deepEqual(nnConsole.stewardsOfAddress('projects@does-not-exist', users, payload), [])
  })

  it('steward:lucas keeps only lucas\u2019s elements', () => {
    const { model, users } = boot({
      lucas: ['projects@phase-1'],
      ana: ['innovation'],
    })
    assert.deepEqual(
      users.map((u) => u.username),
      ['lucas', 'ana'],
    )
    const elements = fixtureElements()
    const matched = nnConsole
      .filterElements(elements, 'steward:lucas', { schema })
      .map((e) => e.id)
      .sort()
    assert.deepEqual(matched, ['projects@milestone-1', 'projects@phase-1'])
  })

  it('the element sheet shows "Steward" with avatars', () => {
    const { booted } = boot({
      lucas: ['projects@phase-1'],
      ana: ['projects@phase-1'],
    })
    const opened = booted.res.state.controller.openEdit({
      elementId: 'projects@phase-1',
      info: true,
    })
    assert.equal(opened, true, 'the element modal opened')
    const modal = booted.document.querySelector('[data-nn-component="edit-modal"]')
    const field = [...modal.querySelectorAll('[data-field]')].find(
      (n) => n.getAttribute('data-field') === 'Steward',
    )
    assert.ok(field, 'the element sheet carries a Steward row')
    const avatars = [...field.querySelectorAll('.nn-avatar')].map((n) => n.textContent)
    assert.deepEqual(avatars.sort(), ['AR', 'LC'])
    assert.match(field.textContent, /Lucas Cervera/)
    assert.match(field.textContent, /Ana Ruiz/)
  })
})
