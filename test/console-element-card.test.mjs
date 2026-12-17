import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodedModelTextOf, modelSlotMarkup, openElementCard } from './helpers/console-slots.mjs'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const consoleDir = join(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'console')

global.nnIcons = require(join(consoleDir, 'nn-icons.js'))
const UI = require(join(consoleDir, 'ui-kit.js'))
const nnReview = require(join(consoleDir, 'review.js'))

describe('Element Card Redesign Contract', () => {
  let document
  let window

  beforeEach(() => {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
      url: 'http://localhost',
    })
    window = dom.window
    document = window.document
    global.window = window
    global.document = document
  })

  function fullCard() {
    return UI.ElementCard(
      {
        id: 'ecto-1',
        name: 'Ecto-1',
        conceptId: 'Fleet Vehicles',
        description: '1959 Cadillac Miller-Meteor.',
        fields: [{ name: 'role', value: 'Interceptor' }],
        markers: [{ id: 'priority', label: 'priority', kind: 'marker', value: 'high' }],
        qud: {
          id: 'ecto-1',
          concept: 'Fleet Vehicles',
          hash: '0123456789abcdef',
          path: 'ghostbusters / fleet-vehicles / ecto-1',
        },
        path: 'ghostbusters / fleet-vehicles / ecto-1',
        tags: ['iconic', 'nyc-fleet'],
        relations: [{ field: 'parked-at', target: 'hq-garage', targetLabel: 'HQ Garage' }],
      },
      { doc: document, domId: 'el-ecto-1', byId: { 'hq-garage': { name: 'HQ Garage' } } },
    )
  }

  describe('Path, tags, relations', () => {
    it('a hostile tag is inert text and an empty tag list renders no row', () => {
      const hostile = '<img src=x onerror=alert(1)>'
      const card = UI.ElementCard({ id: 'h', name: 'H', tags: [hostile] }, { doc: document })
      document.body.appendChild(card)
      assert.equal(card.querySelector('img'), null)
      assert.equal(card.querySelector('[data-tag]').textContent, hostile)
      const empty = UI.ElementCard({ id: 'e', name: 'E', tags: [] }, { doc: document })
      assert.equal(empty.querySelector('[data-nn-component="tag-row"]'), null)
    })

    it('a chip calls onTag with its tag; without onTag chips are not interactive', () => {
      const seen = []
      const card = UI.ElementCard(
        { id: 't', name: 'T', tags: ['pricing', 'ai'] },
        { doc: document, onTag: (t) => seen.push(t) },
      )
      document.body.appendChild(card)
      card
        .querySelector('[data-tag="pricing"]')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      assert.deepEqual(seen, ['pricing'])
      const plain = UI.ElementCard({ id: 'p', name: 'P', tags: ['x'] }, { doc: document })
      assert.equal(plain.querySelector('[data-tag]').getAttribute('role'), null)
    })

    it('review mode still offers "+ tag" on an element without tags', () => {
      const card = UI.ElementCard(
        { id: 'u', name: 'U', fields: [{ name: 'f', value: 'v' }] },
        { doc: document, domId: 'el-u' },
      )
      document.body.appendChild(card)
      const elements = [
        {
          id: 'u',
          concept: 'C',
          name: 'U',
          fields: { f: 'v' },
          tags: [],
          hash: '0123456789abcdef',
        },
      ]
      const store = nnReview.createDraftStore(null, 'm')
      const ctl = nnReview.createReviewController(document, {
        elements,
        store,
        meta: { modelId: 'ghostbusters' },
      })
      ctl.enable()
      assert.ok(card.querySelector('[data-nn-ctl="tag-add"]'), 'tag add on an untagged card')
      ctl.disable()
      assert.equal(
        card.querySelector('[data-nn-component="tag-row"]'),
        null,
        'the helper row goes away with review mode',
      )
    })

    it('"+ tag" proposes the tag in place, without opening the element modal', () => {
      const card = UI.ElementCard(
        { id: 'u', name: 'U', fields: [{ name: 'f', value: 'v' }] },
        { doc: document, domId: 'el-u' },
      )
      document.body.appendChild(card)
      const elements = [
        {
          id: 'u',
          concept: 'C',
          name: 'U',
          fields: { f: 'v' },
          tags: ['old'],
          hash: '0123456789abcdef',
        },
      ]
      const store = nnReview.createDraftStore(null, 'm')
      const ctl = nnReview.createReviewController(document, {
        elements,
        store,
        meta: { modelId: 'ghostbusters' },
      })
      ctl.enable()
      card
        .querySelector('[data-nn-ctl="tag-add"]')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      const input = card.querySelector('[data-nn-ctl="tag-input"]')
      assert.ok(input, 'the button became an input')
      assert.equal(card.querySelector('[data-nn-ctl="tag-add"]'), null, 'in the same place')
      assert.equal(document.querySelector('dialog[open]'), null, 'no modal')
      input.value = 'new-tag'
      input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      const [draft] = store.drafts()
      assert.equal(store.drafts().length, 1)
      assert.equal(draft.field, 'tags')
      assert.deepEqual(draft.proposed, ['old', 'new-tag'])
      ctl.disable()
    })

    it('"+ tag" gives the button back on Escape and proposes nothing', () => {
      const card = UI.ElementCard(
        { id: 'u', name: 'U', fields: [{ name: 'f', value: 'v' }] },
        { doc: document, domId: 'el-u' },
      )
      document.body.appendChild(card)
      const elements = [
        {
          id: 'u',
          concept: 'C',
          name: 'U',
          fields: { f: 'v' },
          tags: [],
          hash: '0123456789abcdef',
        },
      ]
      const store = nnReview.createDraftStore(null, 'm')
      const ctl = nnReview.createReviewController(document, {
        elements,
        store,
        meta: { modelId: 'ghostbusters' },
      })
      ctl.enable()
      card
        .querySelector('[data-nn-ctl="tag-add"]')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      const input = card.querySelector('[data-nn-ctl="tag-input"]')
      input.value = 'half'
      input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      assert.ok(card.querySelector('[data-nn-ctl="tag-add"]'), 'the button is back')
      assert.equal(card.querySelector('[data-nn-ctl="tag-input"]'), null)
      assert.equal(store.drafts().length, 0)
      ctl.disable()
    })

    it('renders path footer, tag row and relation list', () => {
      const card = fullCard()
      document.body.appendChild(card)
      assert.match(
        card.querySelector('.nn-card-path').textContent,
        /ghostbusters \/ fleet-vehicles \/ ecto-1/,
      )
      const tags = card.querySelectorAll('[data-nn-component="tag-row"] .nn-tag')
      assert.equal(tags.length, 2)
      const rel = card.querySelector('[data-nn-component="rel-list"] .nn-rel-row')
      assert.ok(rel)
      assert.equal(rel.getAttribute('data-rel-field'), 'parked-at')
      assert.match(
        rel.querySelector('[data-ku-kind="element"]').getAttribute('data-ku-address'),
        /hq-garage$/,
      )
    })

    it('omits qud, path, tags and relations when not provided (back-compat)', () => {
      const card = UI.ElementCard(
        { id: 'x', name: 'X', fields: [{ name: 'f', value: 'v' }] },
        { doc: document },
      )
      document.body.appendChild(card)
      assert.equal(card.querySelector('[data-nn-component="qud-chip"]'), null)
      assert.equal(card.querySelector('.nn-card-path'), null)
      assert.equal(card.querySelector('[data-nn-component="tag-row"]'), null)
      assert.equal(card.querySelector('[data-nn-component="rel-list"]'), null)
      const value = card.querySelector('[data-ku-kind="value"]')
      assert.equal(value.getAttribute('data-field'), 'f')
      assert.match(value.textContent, /f[\s\S]*v/)
    })

    it('renders a concept icon thumbnail fallback when no image field is present', () => {
      const card1 = UI.ElementCard(
        { id: 'e1a', name: 'Element 1A', conceptId: 'Concept 1', concept: { index: 0, slot: 1 } },
        { doc: document },
      )
      const thumb1 = card1.querySelector('.nn-card-thumb.nn-card-thumb--concept')
      assert.ok(thumb1, 'concept icon thumb rendered for Concept 1')
      assert.equal(thumb1.getAttribute('data-concept-icon'), 'box')
      assert.ok(thumb1.querySelector('svg'), 'SVG icon rendered inside concept thumb')

      const cardEdge = UI.ElementCard(
        { id: 'probe', name: 'Probe', conceptId: 'Edge Cases', concept: { index: 2, slot: 3 } },
        { doc: document },
      )
      const thumbEdge = cardEdge.querySelector('.nn-card-thumb.nn-card-thumb--concept')
      assert.ok(thumbEdge, 'concept icon thumb rendered for Edge Cases')
      assert.equal(thumbEdge.getAttribute('data-concept-icon'), 'flask-conical')
    })

    it('accepts fields as an object (export-console shape) and renders the image thumb plus field rows', () => {
      const card = UI.ElementCard(
        {
          id: 'Person@egon',
          name: 'Dr. Egon Spengler',
          conceptId: 'Person',
          fields: { personId: 'PER-001', image: './assets/people/egon_spengler.png' },
        },
        { doc: document },
      )
      document.body.appendChild(card)
      const thumb = card.querySelector('img.nn-card-thumb')
      assert.ok(thumb, 'image thumb rendered from an object-shaped image field')
      assert.equal(thumb.getAttribute('src'), './assets/people/egon_spengler.png')
      assert.equal(card.querySelector('.nn-card-thumb--concept'), null)
      const personId = card.querySelector('[data-ku-kind="value"][data-field="personId"]')
      assert.ok(personId, 'the field row is listed')
      assert.match(personId.textContent, /PER-001/)
    })

    it('an array-shaped image field and an object-shaped one render the same thumb', () => {
      const fromArray = UI.ElementCard(
        { id: 'a', name: 'A', fields: [{ name: 'image', value: './p.png' }] },
        { doc: document },
      )
      const fromObject = UI.ElementCard(
        { id: 'b', name: 'B', fields: { image: './p.png' } },
        { doc: document },
      )
      assert.equal(
        fromArray.querySelector('img.nn-card-thumb').getAttribute('src'),
        fromObject.querySelector('img.nn-card-thumb').getAttribute('src'),
      )
    })

    it('lazy-mounts the card body only when opened', () => {
      const card = fullCard()
      assert.ok(card.querySelector('.nn-card-body'), 'open card has body immediately')

      const collapsed = UI.ElementCard(
        {
          id: 'ecto-lazy',
          name: 'Ecto Lazy',
          conceptId: 'Fleet Vehicles',
          fields: [{ name: 'role', value: 'Interceptor' }],
          path: 'ghostbusters / ecto-lazy',
        },
        { doc: document, open: false, collapsible: true, lazy: true },
      )
      document.body.appendChild(collapsed)
      assert.equal(
        collapsed.querySelector('.nn-card-body'),
        null,
        'collapsed card has no body in DOM',
      )
      assert.equal(
        collapsed.querySelector('.nn-card-path'),
        null,
        'collapsed card has no footer in DOM',
      )

      collapsed.setOpen(true)
      assert.ok(collapsed.querySelector('.nn-card-body'), 'opening mounts the card body')
      assert.ok(collapsed.querySelector('.nn-card-path'), 'opening mounts the footer')
    })
  })

  describe('EditAnchor', () => {
    it('renders a labeled pencil anchor', () => {
      const a = UI.EditAnchor({ label: 'Edit element name' }, { doc: document })
      assert.equal(a.getAttribute('aria-label'), 'Edit element name')
      assert.ok(a.querySelector('svg'), 'pencil icon')
    })
  })

  describe('Review decoration', () => {
    function decorated() {
      const card = fullCard()
      document.body.appendChild(card)
      const elements = [
        {
          id: 'ecto-1',
          concept: 'Fleet Vehicles',
          name: 'Ecto-1',
          description: '1959 Cadillac Miller-Meteor.',
          fields: { role: 'Interceptor' },
          markers: { priority: 'high' },
          tags: ['iconic', 'nyc-fleet'],
          relations: [{ field: 'parked-at', target: 'hq-garage' }],
          hash: '0123456789abcdef',
        },
      ]
      const store = nnReview.createDraftStore(null, 'ghostbusters')
      const ctl = nnReview.createReviewController(document, {
        elements,
        store,
        meta: { modelId: 'ghostbusters' },
      })
      ctl.enable()
      return { card, store, ctl }
    }

    it('adds name/desc pencils and tag/relation controls', () => {
      const { card } = decorated()
      assert.equal(
        card.querySelector('[data-nn-ctl="edit-toggle"]'),
        null,
        'no per-card edit toggle',
      )
      assert.equal(
        card.querySelector('[data-nn-ctl="name-anchor"]'),
        null,
        'no permanent name pencil: editing lives in the badge flyout',
      )
      assert.equal(
        card.querySelector('[data-nn-ctl="desc-anchor"]'),
        null,
        'no permanent description pencil',
      )
      assert.ok(card.querySelector('.nn-ku-more'), 'the badge carries the + affordance')
      assert.equal(
        card.querySelector('[data-nn-ctl="marker-anchor"]'),
        null,
        'no marker pencil (the Marker primitive is gone)',
      )
      assert.equal(
        card.querySelectorAll('[data-nn-ctl="tag-remove"]').length,
        2,
        'one remove per tag',
      )
      assert.ok(card.querySelector('[data-nn-ctl="tag-add"]'), 'tag add')
      assert.ok(card.querySelector('[data-nn-ctl="rel-retarget"]'), 'relation retarget')
      assert.ok(card.querySelector('[data-nn-ctl="rel-unlink"]'), 'relation unlink')
      assert.ok(card.querySelector('[data-nn-ctl="rel-add"]'), 'relation add')
    })

    it('tag remove records a correction on tags with the full new array', () => {
      const { store, card } = decorated()
      card
        .querySelector('[data-nn-ctl="tag-remove"]')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      const drafts = store.drafts()
      assert.equal(drafts.length, 1)
      assert.equal(drafts[0].kind, 'correction')
      assert.equal(drafts[0].field, 'tags')
      assert.deepEqual(drafts[0].proposed, ['nyc-fleet'])
    })

    it('the badge carries the + flyout, and openEdit opens the KU modal', () => {
      const { card, ctl } = decorated()
      const wrap = card
        .querySelector('.nn-card-head [data-ku-kind="element"]')
        .closest('.nn-ku-wrap')
      assert.ok(wrap.querySelector('.nn-ku-more'), 'the + affordance sits beside the badge')
      assert.ok(wrap.querySelector('[data-ku-action="edit"]'), 'the flyout carries the edit action')
      // This fixture wires a bare controller with no Ku delegation, so the entry point
      // under test is the controller API (the runtime's delegated listener is covered
      // by console-ku-actions).
      assert.equal(typeof ctl.openEdit, 'function')
      assert.equal(ctl.openEdit({ elementId: 'ecto-1', field: '__name' }), true)
      const modal = document.querySelector('[data-nn-component="edit-modal"]')
      assert.ok(modal, 'KU modal opens')
      assert.match(modal.querySelector('h2').textContent, /Ecto-1/)
    })

    it('withholds the proposal anchors when the domain is not proposable', () => {
      const card = fullCard()
      document.body.appendChild(card)
      const elements = [
        {
          id: 'ecto-1',
          concept: 'Fleet Vehicles',
          name: 'Ecto-1',
          fields: { role: 'Interceptor' },
          tags: ['iconic', 'nyc-fleet'],
          relations: [{ field: 'parked-at', target: 'hq-garage' }],
          hash: '0123456789abcdef',
        },
      ]
      const store = nnReview.createDraftStore(null, 'ghostbusters')
      // No meta.modelId: canPropose is false, so the proposal anchors are withheld.
      const ctl = nnReview.createReviewController(document, { elements, store })
      ctl.enable()
      assert.equal(card.querySelector('[data-nn-ctl="tag-remove"]'), null, 'no tag remove')
      assert.equal(card.querySelector('[data-nn-ctl="tag-add"]'), null, 'no tag add')
      assert.equal(card.querySelector('[data-nn-ctl="rel-retarget"]'), null, 'no relation anchors')
      // State decoration is capability-free: the + flyout remains; there is no
      // reviewed mark any more (the console only records changes).
      assert.ok(card.querySelector('.nn-ku-more'), 'the badge keeps its + affordance')
      assert.equal(
        card.querySelector('[data-nn-component="reviewed-toggle"]'),
        null,
        'no reviewed mark is rendered',
      )
    })
  })
})

describe('Single shell end-to-end (runtime renderElement)', () => {
  it('renders qud, path and structured relations through boot()', () => {
    const model = {
      meta: { title: 'T', template: 'ghostbusters' },
      elements: [
        {
          id: 'ecto-1',
          concept: 'Fleet',
          name: 'Ecto-1',
          description: 'Car.',
          fields: { role: 'Interceptor' },
          markers: { priority: 'high' },
          relations: [{ field: 'parked-at', target: 'hq-garage' }],
          hash: '0123456789abcdef',
          modelFile: 'ghostbusters_NN.md',
        },
        {
          id: 'hq-garage',
          concept: 'Fleet',
          name: 'HQ Garage',
          fields: {},
          markers: {},
          hash: 'abcdef0123456789',
        },
      ],
    }
    const filled = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
      .replace(
        /(<script type="application\/json" id="nn-schema">)[\s\S]*?(<\/script>)/,
        '$1{"concepts": [{"name": "Fleet"}]}$2',
      )
      .replace(/<script type="[^"]*" id="nn-model">[\s\S]*?<\/script>/, () =>
        modelSlotMarkup(model),
      )
      .replace(
        /(<script type="application\/json" id="nn-config">)[\s\S]*?(<\/script>)/,
        '$1{"needs":["concept-rail","fulltext-search"]}$2',
      )
      .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '')
    const dom = new JSDOM(filled, { url: 'http://localhost' })
    // The shell stays on the inner dom for the rest of the process (each test
    // file has its own process).
    global.window = dom.window
    global.document = dom.window.document
    global.location = dom.window.location
    global.CustomEvent = dom.window.CustomEvent
    global.Event = dom.window.Event
    global.nnUI = UI
    global.nnReview = nnReview
    const nnConsole = require(join(consoleDir, 'nn-runtime.js'))
    nnConsole.boot(global.document, { modelText: decodedModelTextOf(global.document) })
    const card = openElementCard(global.document, 'ecto-1')
    assert.ok(card, 'the card of the opened element renders')
    if (card.setOpen) card.setOpen(true)
    // The path is the unit's canonical address; the model file is no address.
    assert.match(card.querySelector('.nn-card-path').textContent, /@ecto-1$/)
    const rel = card.querySelector('[data-nn-component="rel-list"] .nn-rel-row')
    assert.ok(rel, 'structured relation list (no legacy .rel-list)')
    assert.match(
      rel.querySelector('[data-ku-kind="element"]').getAttribute('data-ku-address'),
      /hq-garage$/,
    )
    assert.equal(card.querySelector('.rel-list'), null, 'legacy relation markup gone')
    assert.equal(
      card.querySelector('[data-nn-component="tag-row"]'),
      null,
      'no tag row without payload tags',
    )
  })

  it('shows the canonical unit address in .nn-card-path instead of element.location', () => {
    const model = {
      meta: {
        title: 'Content',
        modelId: 'domain',
        models: [{ id: 'lucas-generic', title: 'Lucas Generic' }],
      },
      elements: [
        {
          id: 'lucas-generic@lucas-generic',
          slug: 'lucas-generic',
          modelId: 'lucas-generic',
          concept: 'Series',
          name: 'Lucas Generic',
          location: 'lucas-generic_coNNtent_NN.md@## Series: Lucas Generic',
          modelFile: 'series/lucas-generic/lucas-generic_coNNtent_NN.md',
          fields: { language: 'es' },
          hash: '0123456789abcdef',
        },
      ],
      matrices: [],
    }
    const filled = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
      .replace(
        /(<script type="application\/json" id="nn-schema">)[\s\S]*?(<\/script>)/,
        '$1{"concepts": [{"name": "Series"}]}$2',
      )
      .replace(/<script type="[^"]*" id="nn-model">[\s\S]*?<\/script>/, () =>
        modelSlotMarkup(model),
      )
      .replace(
        /(<script type="application\/json" id="nn-config">)[\s\S]*?(<\/script>)/,
        '$1{"needs":["concept-rail","fulltext-search"]}$2',
      )
      .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '')
    const dom = new JSDOM(filled, { url: 'http://localhost/#lucas-generic@lucas-generic' })
    global.window = dom.window
    global.document = dom.window.document
    global.location = dom.window.location
    global.CustomEvent = dom.window.CustomEvent
    global.Event = dom.window.Event
    global.nnUI = UI
    global.nnReview = nnReview
    const nnConsole = require(join(consoleDir, 'nn-runtime.js'))
    nnConsole.boot(global.document, { modelText: decodedModelTextOf(global.document) })
    const navCard = global.document.querySelector(
      '#nn-tab-navigator [data-nn-component="element-card"]',
    )
    assert.ok(navCard, 'Navigator renders the element card')
    assert.equal(
      navCard.querySelector('.nn-card-path')?.textContent,
      'lucas-generic@lucas-generic',
      'footer path shows the canonical address instead of element.location',
    )
    dom.window.close()
  })

  // The sourceUrl link contract moved to `console-source-url.test.ts` and the
  // runtime's `safeSourceHref` (SCS S1.5).
})
