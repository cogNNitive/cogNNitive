// Contract for the console deep links that `skills/nn-navigation/SKILL.md` documents.
//
// Agents hand these URLs to people, so every form the skill names must open what the
// skill says it opens. The forms live in one fenced `deep-link-contract` block of the
// skill; this suite reads that block, fills the placeholders from a small qualified-id
// domain and boots the console on each result. A form the runtime stops honouring, or a
// form the skill stops listing, turns this red.
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bootConsole, nnConsole } from './helpers/console-boot.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SKILL = join(here, '..', 'skills', 'nn-navigation', 'SKILL.md')
const skillText = existsSync(SKILL) ? readFileSync(SKILL, 'utf8') : ''

// A domain whose element ids are qualified (`<model>@<slug>`), the normal shape of a real
// payload. The slug alone is NOT an id: that is the mistake the skill exists to prevent.
const MODEL_ID = 'ops_notes'
const SLUG = 'call-57'
const ID = `${MODEL_ID}@${SLUG}`
const CONCEPT = 'Note'

const FIELD = 'status'
const CHANGE_ID = 'ops_changes_NN#c-01'
const RUN_MODEL = 'procedure_runs'
const RUN_SLUG = 'run-01'
const RUN_ID = `${RUN_MODEL}@${RUN_SLUG}`
const RUN_STEP = 'review'

const model = {
  meta: {
    title: 'Ops',
    modelId: 'ops',
    models: [
      { id: MODEL_ID, title: 'Ops notes', storage: { kind: 'compact' }, elementCount: 2 },
      {
        id: RUN_MODEL,
        title: 'Procedure runs',
        storage: { kind: 'compact' },
        elementCount: 1,
      },
      { id: 'changes', title: 'Changes', blueprint: 'changes', family: 'changes', elementCount: 1 },
    ],
  },
  elements: [
    { id: ID, slug: SLUG, name: 'Call 57', concept: CONCEPT, modelId: MODEL_ID, fields: {} },
    {
      id: `${MODEL_ID}@call-60`,
      slug: 'call-60',
      name: 'Call 60',
      concept: CONCEPT,
      modelId: MODEL_ID,
      fields: {},
    },
    {
      id: RUN_ID,
      slug: RUN_SLUG,
      name: 'Run 01',
      concept: 'Procedure Run',
      modelId: RUN_MODEL,
      fields: {},
    },
    {
      id: CHANGE_ID,
      slug: 'c-01',
      name: 'c-01',
      concept: 'Change',
      modelId: 'changes',
      fields: { op: 'update_field', status: 'applied' },
    },
  ],
  matrices: [],
}
const schema = {
  concepts: [
    { name: CONCEPT, fields: [{ name: FIELD, type: 'string', description: 'Lifecycle' }] },
    { name: 'Procedure Run', fields: [] },
  ],
}

function open(hash, { scrolls = [], sheets } = {}) {
  const ctx = bootConsole({
    model,
    schema,
    url: 'http://localhost/' + hash,
    ...(sheets ? { sheets } : {}),
    before: (document) => {
      document.defaultView.Element.prototype.scrollIntoView = function () {
        scrolls.push(this.id || '')
      }
    },
  })
  return { ...ctx, scrolls }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

async function until(cond, ms = 2000) {
  const end = Date.now() + ms
  while (!cond() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 10))
}

describe('canonical #<address> routing replaces legacy #el- links', () => {
  it('opens the unit in Navigator from #<model>@<slug> and preserves the hash', () => {
    const { document, dom } = open(`#${ID}`)
    const navPanel = document.querySelector('#nn-tab-navigator')
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    const card = navPanel.querySelector('[data-nn-component="element-card"]')
    assert.ok(card, 'the card of the named element is mounted in Navigator')
    assert.equal(card.getAttribute('data-element-id'), ID)
    assert.equal(dom.window.location.hash, `#${ID}`, 'the canonical address stays in the hash')
    dom.window.close()
  })

  it('opens the card in Navigator when only the hash changes on an already open console', async () => {
    const { dom, document } = open('')
    dom.window.location.hash = `#${ID}`
    await until(() =>
      document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'),
    )
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(
      document
        .querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
        ?.getAttribute('data-element-id'),
      ID,
    )
    dom.window.close()
  })

  it('preserves query parameters after ? when switching from another view to #<address>', async () => {
    const { dom, document } = open('#domain')
    assert.equal(document.__nnConsoleState.tabs.current(), 'domain')
    dom.window.location.hash = `#${ID}?q=unmatched-query`
    await until(() =>
      document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'),
    )
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(document.getElementById('nn-search').value, 'unmatched-query')
    assert.equal(
      document
        .querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
        ?.getAttribute('data-element-id'),
      ID,
    )
    dom.window.close()
  })

  it('navigates to Navigator when clicking a relation pill on an ElementCard', async () => {
    const relModel = {
      ...model,
      elements: [
        {
          ...model.elements[0],
          relations: [{ field: 'next', target: `${MODEL_ID}@call-60`, targetLabel: 'Call 60' }],
        },
        model.elements[1],
      ],
    }
    const ctx = bootConsole({ model: relModel, schema, url: `http://localhost/#${ID}` })
    const target = ctx.document.querySelector('#nn-tab-navigator .nn-navigator-relations-target')
    assert.match(target?.textContent ?? '', /Call 60/, 'the relation target is a clickable control')
    target.click()
    await until(
      () =>
        ctx.document
          .querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
          ?.getAttribute('data-element-id') === `${MODEL_ID}@call-60`,
    )
    assert.equal(ctx.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(
      ctx.document
        .querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
        ?.getAttribute('data-element-id'),
      `${MODEL_ID}@call-60`,
    )
    // The hop carries the source so the Navigator can offer the way back.
    assert.match(ctx.dom.window.location.hash, new RegExp(`^#${MODEL_ID}@call-60\\?from=`))
    ctx.dom.window.close()
  })
})

describe('#navigator&…&element=<full qualified id> opens the element in the Navigator', () => {
  const navigator = (document) => document.querySelector('#nn-tab-navigator')
  const nav = (element) => `#navigator&focus=${MODEL_ID}&concept=${CONCEPT}&element=${element}`

  for (const [label, element] of [
    ['raw @', ID],
    ['percent-encoded %40', `${MODEL_ID}%40${SLUG}`],
  ]) {
    it(`resolves the full id written with ${label}`, () => {
      const { document, dom } = open(nav(element))
      const panel = navigator(document)
      assert.ok(panel.querySelector('[data-nn-component="element-card"]'), 'the card is shown')
      assert.doesNotMatch(panel.textContent, /Element not found/)
      assert.match(dom.window.location.hash, /^#navigator/, 'the Navigator hash stays')
    })
  }

  it('reports "Element not found" when element= carries only the slug', () => {
    const { document } = open(nav(SLUG))
    assert.match(navigator(document).textContent, /Element not found in this model/)
  })

  it('openInNavigator from another tab switches to Navigator and preserves the full deep-link hash', async () => {
    const { document, dom } = open('#domain')
    assert.equal(document.__nnConsoleState.tabs.current(), 'domain')
    const ok = nnConsole.openInNavigator(document, {
      focus: MODEL_ID,
      concept: CONCEPT,
      element: ID,
    })
    assert.equal(ok, true)
    await tick()
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(
      dom.window.location.hash,
      `#${ID}`,
      'switching to Navigator writes the clean canonical address hash without overwriting to #navigator',
    )
    const panel = navigator(document)
    assert.ok(panel.querySelector('[data-nn-component="element-card"]'), 'the element card renders')
    assert.doesNotMatch(panel.textContent, /Element not found/)
  })

  it('openInNavigator reaches the Navigator through the tabs API even when the tab button is absent from the DOM', async () => {
    const { document, dom } = open('#domain')
    // Some regenerated consoles ship without the Navigator tab button in the DOM; the tabs
    // API is still the authority that switches the panel and mounts the view (#1614).
    const navBtn = document.querySelector('.nn-view-tab[data-tab="navigator"]')
    assert.ok(navBtn, 'the console boots with a Navigator tab button')
    navBtn.remove()
    assert.equal(document.querySelector('.nn-view-tab[data-tab="navigator"]'), null)
    assert.equal(typeof document.__nnConsoleState.tabs.select, 'function')
    assert.equal(document.__nnConsoleState.tabs.current(), 'domain', 'still on the previous tab')
    const ok = nnConsole.openInNavigator(document, {
      focus: MODEL_ID,
      concept: CONCEPT,
      element: ID,
    })
    assert.equal(ok, true, 'a missing tab button must not turn the deep link into a no-op')
    await tick()
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(dom.window.location.hash, `#${ID}`)
    const panel = document.querySelector('#nn-tab-navigator')
    assert.ok(panel, 'the Navigator panel is mounted')
    assert.doesNotMatch(panel.textContent || '', /Element not found/)
  })

  it('openInNavigator returns false only when neither a tab button nor the tabs API can open Navigator', () => {
    const { document } = open('#domain')
    document.querySelector('.nn-view-tab[data-tab="navigator"]').remove()
    const tabs = document.__nnConsoleState.tabs
    const saved = tabs.select
    tabs.select = undefined
    try {
      assert.equal(nnConsole.openInNavigator(document, { focus: MODEL_ID }), false)
    } finally {
      tabs.select = saved
    }
  })
})

describe('view hashes', () => {
  it('#<view> selects that view and the legacy #explorer&q=<text> searches in Navigator', () => {
    const nav = open('#navigator')
    assert.equal(nav.document.__nnConsoleState.tabs.current(), 'navigator')

    const query = open('#explorer&q=' + encodeURIComponent('Call 60'))
    assert.equal(query.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(query.document.getElementById('nn-search').value, 'Call 60')
    for (const legacy of ['explorer', 'structure', 'files', 'matrices']) {
      const ctx = open('#' + legacy)
      assert.equal(ctx.document.__nnConsoleState.tabs.current(), 'navigator', '#' + legacy)
      ctx.dom.window.close()
    }
  })
})

describe('skills/nn-navigation documents exactly the forms this suite proves', () => {
  const block = /```deep-link-contract\n([\s\S]*?)```/.exec(skillText)?.[1] ?? ''
  const forms = block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, template] = line.split(/\s{2,}/)
      return { name, template }
    })

  const fill = (template) =>
    template
      .replaceAll('{id}', ID)
      .replaceAll('{id_encoded}', `${MODEL_ID}%40${SLUG}`)
      .replaceAll('{model}', MODEL_ID)
      .replaceAll('{concept}', CONCEPT)
      .replaceAll('{field}', FIELD)
      .replaceAll('{run_model}', RUN_MODEL)
      .replaceAll('{run_id}', encodeURIComponent(RUN_ID))
      .replaceAll('{step}', RUN_STEP)
      .replaceAll('{change_id}', encodeURIComponent(CHANGE_ID))
      .replaceAll('{view}', 'metamodel')
      .replaceAll('{query}', encodeURIComponent('Call 60'))

  it('carries a deep-link-contract block', () => {
    assert.ok(forms.length >= 8, `the skill lists ${forms.length} forms, expected at least 8`)
  })

  it('opens every listed form on a qualified-id domain', () => {
    const panel = ({ document }) => document.querySelector('#nn-tab-navigator')
    const stepSheets = nnConsole.createSheetRegistry()
    stepSheets.register({
      id: 'procedure-run',
      title: 'Run',
      unit: 'element',
      concept: 'Procedure Run',
      order: 90,
      mount(sheetCtx) {
        sheetCtx.container.setAttribute('data-focused-step', sheetCtx.viewData.focusStep || '')
      },
    })
    const resolvers = {
      'navigator-element': (ctx) =>
        assert.ok(panel(ctx).querySelector('[data-nn-component="element-card"]')),
      'navigator-element-encoded': (ctx) =>
        assert.ok(panel(ctx).querySelector('[data-nn-component="element-card"]')),
      'navigator-run-step': (ctx) => {
        const card = panel(ctx).querySelector('[data-nn-component="element-card"]')
        assert.ok(card, 'the run element opens')
        card.__mountBody()
        assert.equal(
          card.querySelector('[data-focused-step]')?.getAttribute('data-focused-step'),
          RUN_STEP,
          'the run sheet receives the requested step focus',
        )
      },
      'navigator-concept': (ctx) =>
        assert.ok(panel(ctx).querySelector(`[data-navigator-member="${ID}"]`)),
      'navigator-model': (ctx) =>
        assert.ok(panel(ctx).querySelector(`[data-navigator-member="${ID}"]`)),
      'navigator-field': (ctx) => assert.match(panel(ctx).textContent, /status[sS]*string/),
      view: ({ document }) => assert.equal(document.__nnConsoleState.tabs.current(), 'metamodel'),
      'navigator-search': ({ document }) =>
        assert.equal(document.getElementById('nn-search').value, 'Call 60'),
      'navigator-changes': (ctx) =>
        assert.ok(panel(ctx).querySelector(`[data-navigator-member="${CHANGE_ID}"]`)),
      'navigator-change': (ctx) =>
        assert.ok(panel(ctx).querySelector('[data-nn-component="element-card"]')),
    }
    const known = new Set(Object.keys(resolvers))
    for (const { name, template } of forms) {
      assert.ok(known.has(name), `"${name}" is a form this suite knows how to prove`)
      const ctx = open(fill(template), name === 'navigator-run-step' ? { sheets: stepSheets } : {})
      resolvers[name](ctx)
      if (name === 'navigator-run-step') ctx.dom.window.close()
    }
    assert.deepEqual(
      [...new Set(forms.map((f) => f.name))].sort(),
      [...known].sort(),
      'the skill lists every proven form, and only those',
    )
  })

  it('keeps the Navigator hash in the address bar, unlike a consumed #el- link', () => {
    const written = `#navigator&focus=${MODEL_ID}&concept=${CONCEPT}&element=${ID}`
    const first = open(written)
    assert.equal(first.dom.window.location.hash, written, 'the Navigator link survives the boot')
    const reopened = open(first.dom.window.location.hash)
    assert.ok(
      reopened.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'),
      'so a reload or a pasted copy lands on the same element',
    )
  })

  it('states the always-link rule', () => {
    assert.match(skillText, /ALWAYS include a console link/i)
    assert.match(skillText, /deep link/i)
    assert.match(skillText, /fenced (code )?block/i, 'URLs travel as copyable text, not as links')
    assert.doesNotMatch(
      skillText,
      /^\[[^\]]+\]\(file:\/\/\/[^)]*#/m,
      'the skill never models a markdown file: link with a fragment',
    )
  })
})

describe('#<canonical address> opens the unit directly in Navigator', () => {
  const navigator = (document) => document.querySelector('#nn-tab-navigator')

  it('opens an element by literal #<model>@<slug> without percent-encoding @', () => {
    const { document, dom } = open(`#${ID}`)
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    const card = navigator(document).querySelector('[data-nn-component="element-card"]')
    assert.ok(card, 'the element card renders in Navigator')
    assert.equal(card.getAttribute('data-element-id'), ID)
    assert.equal(card.querySelector('.nn-card-path')?.textContent, ID)
    assert.equal(dom.window.location.hash, `#${ID}`, 'URL tail matches the card address verbatim')
    dom.window.close()
  })

  it('opens a model, concept section, field, and field value by canonical address', () => {
    const docCtx = open(`#${MODEL_ID}`)
    assert.equal(docCtx.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.ok(navigator(docCtx.document).querySelector(`[data-navigator-member="${ID}"]`))
    assert.equal(docCtx.dom.window.location.hash, `#${MODEL_ID}`)
    docCtx.dom.window.close()

    const secCtx = open(`#${MODEL_ID}@concept:note`)
    assert.equal(secCtx.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.ok(navigator(secCtx.document).querySelector(`[data-navigator-member="${ID}"]`))
    assert.equal(secCtx.dom.window.location.hash, `#${MODEL_ID}@concept:note`)
    secCtx.dom.window.close()

    const fldCtx = open(`#${MODEL_ID}@concept:note&${FIELD}`)
    assert.equal(fldCtx.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.match(navigator(fldCtx.document).textContent, /status[\s\S]*Lifecycle/)
    assert.equal(fldCtx.dom.window.location.hash, `#${MODEL_ID}@concept:note&${FIELD}`)
    fldCtx.dom.window.close()

    const valCtx = open(`#${ID}&${FIELD}`)
    assert.equal(valCtx.document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(
      navigator(valCtx.document)
        .querySelector('[data-nn-component="element-card"]')
        ?.getAttribute('data-element-id'),
      ID,
    )
    assert.equal(valCtx.dom.window.location.hash, `#${ID}&${FIELD}`)
    valCtx.dom.window.close()
  })

  it('separates filter query parameters with ? so & in an address stays intact', () => {
    const { document, dom } = open(`#${MODEL_ID}@concept:note?q=Call%2060`)
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.equal(document.getElementById('nn-search').value, 'Call 60')
    assert.equal(navigator(document).querySelector(`[data-navigator-member="${ID}"]`), null)
    assert.ok(navigator(document).querySelector(`[data-navigator-member="${MODEL_ID}@call-60"]`))
    assert.equal(dom.window.location.hash, `#${MODEL_ID}@concept:note?q=Call%2060`)
    dom.window.close()
  })

  it('opens a body address (#<model>@<slug>&#body) on the element card', () => {
    const { document, dom } = open(`#${ID}&#body`)
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    const card = navigator(document).querySelector('[data-nn-component="element-card"]')
    assert.equal(card?.getAttribute('data-element-id'), ID)
    assert.equal(dom.window.location.hash, `#${ID}&#body`)
    dom.window.close()
  })

  it('reports missing element in Navigator for an unknown address and keeps the hash', () => {
    const { document, dom } = open(`#${MODEL_ID}@nope`)
    assert.equal(document.__nnConsoleState.tabs.current(), 'navigator')
    assert.match(navigator(document).textContent, /Element not found in this model/)
    assert.equal(dom.window.location.hash, `#${MODEL_ID}@nope`)
    dom.window.close()
  })

  it('does not route a bare slug or unknown #el- prefix as a canonical address', () => {
    const slugCtx = open(`#${SLUG}`)
    assert.equal(
      slugCtx.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'),
      null,
      'a bare slug opens no element',
    )
    slugCtx.dom.window.close()

    const legacyEl = open(`#el-${ID}`)
    assert.equal(
      legacyEl.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]'),
      null,
      'an #el- prefix opens no element',
    )
    legacyEl.dom.window.close()
  })
})
