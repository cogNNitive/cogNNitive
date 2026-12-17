// S3b groups 9-12 end to end: a real fixture domaiNN is exported through
// scripts/export-console.mjs and the result is booted in jsdom, so none of this
// rests on a hand-fed payload.
import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  nnConsole,
  bootConsole,
  openElementCard,
  openModelSheets,
} from './helpers/console-boot.mjs'
import { openUnitModal, openCitation } from './helpers/console-contract.mjs'
import { modelOf, slotTextOf } from './helpers/console-slots.mjs'

const execFileAsync = promisify(execFile)
const here = dirname(fileURLToPath(import.meta.url))
const scriptPath = resolve(here, '..', 'scripts', 'export-console.mjs')

const BLUEPRINT = `---
level: 2
spec_version: V_0-1-0
title: "Roadmap"
---

# NN Concept Definition
## NN Concept Definition: Initiative
type:: list

## NN Concept Definition: Person
type:: list

# NN Field Definition
## NN Field Definition: tags
concept:: *
type:: select
options:: []
multiple:: true

## NN Field Definition: stage
concept:: Initiative
type:: select
options:: [idea, build, run]

## NN Field Definition: owner
concept:: Initiative
type:: reference
target_concepts:: [Person]

## NN Field Definition: peer
concept:: Initiative
type:: reference

## NN Field Definition: demo
concept:: Initiative
type:: video

## NN Field Definition: clip
concept:: Initiative
type:: video

## NN Field Definition: voice
concept:: Initiative
type:: audio

## NN Field Definition: brief
concept:: Initiative
type:: markdown_inline

## NN Field Definition: home
concept:: Initiative
type:: knowledge
`

const model = (body) =>
  `---\ntitle: "x"\nmodel_version: "V_1-0-0"\nlevel: 3\nparent_spec:\n  name: "roadmap_V_0-1-0"\n---\n\n${body}\n`

const ROADMAP = model(`# NN Initiative
tags:: [core]

## NN Initiative: Alpha
  slug:: alpha
  tags:: [AI, Pricing]
  stage:: build
  owner:: [[Ana]]
  peer:: [[Beta]]
  demo:: sources/demo.mp4
  clip:: https://example.com/v.mp4
  voice:: sources/voiceover.m4a
  brief:: **bold** and [bad](javascript:alert(1))
  home:: [[kNNowledge/pricing_NN.md]]
  sources:: sources/nn/interview.md@## Clients

## NN Initiative: Beta
  slug:: beta
  tags:: ai
  stage:: idea
  home:: [[kNNowledge/unknown_NN.md]]

# NN Person
## NN Person: Ana
  slug:: ana

## NN Person: Ben
  slug:: ben`)

const PRICING = model(`# NN Person
## NN Person: Zed
  slug:: zed

## NN Person: Retail
  slug:: retail
  tags:: retail`)

function slotOf(html, id) {
  const text = slotTextOf(html, id)
  assert.ok(text !== null, `slot ${id} present`)
  return id === 'nn-model' ? modelOf(html) : JSON.parse(text)
}

describe('S3b parity (groups 9-12) on a real export', () => {
  let root
  let schema
  let model_
  let scoped

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-s3b-'))
    const dir = join(root, 'specs', 'bluepriNNts', 'roadmap')
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'spec_NN.md'), BLUEPRINT, 'utf-8')
    await mkdir(join(root, 'models'), { recursive: true })
    await writeFile(join(root, 'models', 'roadmap_NN.md'), ROADMAP, 'utf-8')
    await writeFile(join(root, 'models', 'pricing_NN.md'), PRICING, 'utf-8')
    await mkdir(join(root, 'sources', 'nn'), { recursive: true })
    await writeFile(join(root, 'sources', 'demo.mp4'), 'x', 'utf-8')
    await writeFile(join(root, 'sources', 'voiceover.m4a'), 'x', 'utf-8')
    await writeFile(
      join(root, 'sources', 'nn', 'interview.md'),
      '# Interview\n\n## Clients\nAcme buys.\n',
      'utf-8',
    )
    await execFileAsync(process.execPath, [scriptPath, root, '--domain', '--no-open'])
    const html = await readFile(join(root, 'domaiNN_console.html'), 'utf-8')
    schema = slotOf(html, 'nn-schema')
    model_ = slotOf(html, 'nn-model')
    await execFileAsync(process.execPath, [scriptPath, root, 'roadmap', '--no-open'])
    const files = await readdir(join(root, 'artifacts'), { recursive: true })
    const deeper = files.find((f) => String(f).endsWith('.html'))
    assert.ok(deeper, 'a scoped console was written under artifacts/')
    scoped = slotOf(await readFile(join(root, 'artifacts', deeper), 'utf-8'), 'nn-model')
  })

  after(() => rm(root, { recursive: true, force: true }))

  const el = (m, name) => m.elements.find((e) => e.name === name)

  describe('group 9: tags in the payload', () => {
    it('carries own tags in fields.tags and inherited in inherited.tags', () => {
      assert.deepEqual(el(model_, 'Alpha').fields.tags, ['AI', 'Pricing'])
      assert.deepEqual(el(model_, 'Alpha').inherited.tags.value, ['core'])
      assert.equal(el(model_, 'Beta').fields.tags, 'ai')
      assert.deepEqual(el(model_, 'Beta').inherited.tags.value, ['core'])
      assert.equal(el(model_, 'Ana').fields.tags, undefined)
    })
  })

  describe('group 10: relative links', () => {
    it('rebases a declared video for a console written deeper, leaves remote values alone', () => {
      assert.equal(el(scoped, 'Alpha').fields.demo, '../../sources/demo.mp4')
      assert.equal(el(scoped, 'Alpha').fields.clip, 'https://example.com/v.mp4')
    })

    it('the domain console at the root keeps ./ relative values', () => {
      assert.equal(el(model_, 'Alpha').fields.demo, './sources/demo.mp4')
    })

    it('citation entries keep a domain-relative path and gain an href relative to the file', () => {
      const atRoot = el(model_, 'Alpha').citations.sources[0]
      assert.equal(atRoot.path, 'sources/nn/interview.md')
      assert.equal(atRoot.href, './sources/nn/interview.md')
      const deep = el(scoped, 'Alpha').citations.sources[0]
      assert.equal(deep.path, 'sources/nn/interview.md')
      assert.equal(deep.href, '../../sources/nn/interview.md')
    })
  })

  // `view` is how Navigator shows the elements: every element as a card, or the full card of Alpha.
  function boot(extra = {}, view = 'sheets') {
    const registry = nnConsole.createViewRegistry()
    let ctx
    registry.register({
      id: 'probe',
      title: 'probe',
      icon: 'chart',
      order: 20,
      kind: 'editable',
      mount(c) {
        ctx = c
      },
    })
    const booted = bootConsole({ registry, model: model_, schema, ...extra })
    booted.document.querySelector('.nn-view-tab[data-tab="probe"]').click()
    const idOf = (name) => model_.elements.find((e) => e.name === name).id
    if (view === 'card') {
      openElementCard(
        booted.document,
        model_.elements.findIndex((e) => e.name === 'Alpha'),
      )
    } else {
      openModelSheets(booted.document, { modelId: 'roadmap' })
    }
    return { ...booted, ctx, idOf, controller: booted.res.controller }
  }

  describe('group 10: select, reference, media in the booted console', () => {
    it('a declared select renders a pill and edits through a select with no free-text input', () => {
      const booted = boot({}, 'card')
      const { document, idOf } = booted
      assert.ok(
        [...document.querySelectorAll('.nn-field-select')].some((n) => n.textContent === 'build'),
        'stage renders as a pill',
      )
      const modal = openUnitModal(booted, { elementId: idOf('Alpha'), field: 'stage' }).el
      assert.ok(modal.querySelector('select[data-nn-widget="select"]'))
      assert.equal(
        modal.querySelector('input[type="text"]'),
        null,
        'no free-text input for a select',
      )
    })

    it('reference candidates come from the target concepts of the collection, by address', () => {
      const booted = boot({}, 'card')
      const { document, idOf } = booted
      const window = document.defaultView
      const modal = openUnitModal(booted, { elementId: idOf('Alpha'), field: 'owner' }).el
      const options = [...modal.querySelectorAll('[data-nn-reference-option]')].map(
        (o) => o.textContent,
      )
      // Every Person in the domaiNN, titled and addressed (a range, not a bare name).
      assert.ok(
        options.some((t) => /^Ana - /.test(t)),
        'Ana is offered with her address',
      )
      assert.ok(
        options.some((t) => /^Ben - /.test(t)),
        'Ben is offered with his address',
      )
      assert.ok(!options.some((t) => /^Alpha - /.test(t)), 'an Initiative is not a Person')
      const input = modal.querySelector('.nn-edit-reference input')
      const ben = [...modal.querySelectorAll('[data-nn-reference-option]')].find((o) =>
        /^Ben - /.test(o.textContent),
      )
      ben.dispatchEvent(new window.Event('click', { bubbles: true }))
      // Same model: the relative form of the address is what gets written.
      assert.equal(input.value, '@ben')
      modal
        .querySelector('.nn-edit-btn-save')
        .dispatchEvent(new window.Event('click', { bubbles: true }))
      const stored = Object.keys(window.localStorage)
        .map((k) => window.localStorage.getItem(k))
        .join('|')
      assert.ok(stored.includes('@ben'), 'the draft stores the address, not the title')
    })

    it('a reference with no declared targets offers every concept of the collection', () => {
      const booted = boot({}, 'card')
      const modal = openUnitModal(booted, { elementId: booted.idOf('Alpha'), field: 'peer' })
      const options = [...modal.el.querySelectorAll('[data-nn-reference-option]')].map(
        (o) => o.textContent,
      )
      assert.ok(options.some((t) => /^Alpha - /.test(t)))
      assert.ok(options.some((t) => /^Beta - /.test(t)))
      assert.ok(options.some((t) => /^Ana - /.test(t)))
      // The collection is domaiNN-wide: another model's Persons are in it.
      assert.ok(options.some((t) => /^Zed - /.test(t)))
      assert.ok(options.some((t) => /^Retail - /.test(t)))
    })

    it('a declared video renders a player, and so does a remote declared video', () => {
      const { document } = boot({}, 'card')
      const srcs = [...document.querySelectorAll('video.nn-field-media')].map((v) =>
        v.getAttribute('src'),
      )
      assert.ok(srcs.includes('./sources/demo.mp4'))
      assert.ok(srcs.includes('https://example.com/v.mp4'))
    })

    it('a declared audio field renders an audio element, not a video one', () => {
      const { document } = boot({}, 'card')
      const audios = [...document.querySelectorAll('audio.nn-field-media')].map((a) =>
        a.getAttribute('src'),
      )
      assert.ok(audios.includes('./sources/voiceover.m4a'), audios.join(','))
      const videos = [...document.querySelectorAll('video.nn-field-media')].map((v) =>
        v.getAttribute('src'),
      )
      assert.ok(!videos.includes('./sources/voiceover.m4a'), 'audio must not render as video')
    })
  })

  describe('group 11: markdown through the booted console', () => {
    it('a markdown_inline field renders structure and the unsafe link stays text', () => {
      const { document } = boot({}, 'card')
      const md = document.querySelector('.nn-field-markdown')
      assert.ok(md, 'markdown field rendered through the safe renderer')
      assert.equal(md.querySelector('strong').textContent, 'bold')
      assert.equal(md.querySelector('a'), null, 'javascript: link is not an anchor')
    })
  })

  describe('group 12: tag row, knowledge click-through, open original', () => {
    const cards = (document) =>
      [...document.querySelectorAll('#nn-tab-navigator [data-nn-component="element-card"]')].map(
        (c) => c.getAttribute('data-element-id'),
      )
    const cardOf = (document, id) =>
      document.querySelector(`#nn-tab-navigator article[data-element-id="${id}"]`)

    it('shows the tag chips from effective tags and none when empty', () => {
      const { document, idOf } = boot()
      const chips = [
        ...cardOf(document, idOf('Alpha')).querySelectorAll(
          '[data-nn-component="tag-row"] [data-tag]',
        ),
      ]
      assert.deepEqual(
        chips.map((c) => c.getAttribute('data-tag')),
        ['ai', 'pricing', 'core'],
      )
      assert.equal(
        cardOf(document, idOf('Ana')).querySelector('[data-nn-component="tag-row"] [data-tag]'),
        null,
        'no tag chips for an element with no tags',
      )
    })

    it('clicking a chip adds tags:<t> to the filter and filters', () => {
      const { document, idOf } = boot()
      cardOf(document, idOf('Alpha')).querySelector('[data-tag="pricing"]').click()
      assert.match(document.getElementById('nn-search').value, /tags:pricing/)
      assert.deepEqual(cards(document), [idOf('Alpha')])
    })

    it('tags: is exact, so tags:ai does not list the retail-tagged element', () => {
      const { document, idOf } = boot()
      cardOf(document, idOf('Alpha')).querySelector('[data-tag="ai"]').click()
      assert.deepEqual(cards(document).sort(), [idOf('Alpha'), idOf('Beta')].sort())
    })

    it('a knowledge pill naming a model opens that model in Navigator', () => {
      const { document, idOf } = boot()
      const pill = cardOf(document, idOf('Alpha')).querySelector('[data-field-type="knowledge"]')
      assert.equal(pill.getAttribute('data-knowledge-bound'), 'true')
      pill.click()
      const pricingId = model_.meta.models.find((m) => m.filePath === 'models/pricing_NN.md').id
      assert.match(
        document.defaultView.location.hash,
        new RegExp('^#' + pricingId.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&') + '\\b'),
        'the pill follows the bound model',
      )
      assert.ok(cards(document).length > 0)
      assert.ok(
        cards(document).every(
          (id) => model_.elements.find((e) => e.id === id).modelId === pricingId,
        ),
      )
    })

    it('an unknown model is inert and offers no create or bind control', () => {
      const { document, idOf } = boot()
      const pill = cardOf(document, idOf('Beta')).querySelector('[data-field-type="knowledge"]')
      assert.equal(pill.getAttribute('data-knowledge-bound'), null)
      const before = document.getElementById('nn-search').value
      assert.doesNotThrow(() => pill.click())
      assert.equal(document.getElementById('nn-search').value, before)
      assert.equal(
        document.querySelector('[data-nn-ctl="knowledge-create"], [data-nn-ctl="knowledge-bind"]'),
        null,
      )
    })

    it('the citation dialog offers Open original for a resolved entry', () => {
      const { document, idOf } = boot()
      document.defaultView.HTMLDialogElement.prototype.showModal ||= function () {
        this.setAttribute('open', '')
      }
      openCitation(cardOf(document, idOf('Alpha')), { field: 'sources' })
      const link = document.getElementById('nn-citation-dialog').querySelector('a.nn-cite-open')
      assert.ok(link, 'Open original link')
      assert.equal(link.getAttribute('href'), './sources/nn/interview.md')
      assert.equal(link.getAttribute('target'), '_blank')
      assert.equal(link.getAttribute('rel'), 'noopener noreferrer')
    })
  })
})

describe('Open original: unsafe and unresolved entries get no link', () => {
  it('error entries and javascript: hrefs show no link', () => {
    const entries = [
      { path: 'sources/a.md', error: 'missing', href: './sources/a.md' },
      { path: 'sources/b.md', href: 'javascript:alert(1)' },
      { path: 'sources/c.md' },
    ]
    const { document } = bootConsole({
      model: {
        meta: { title: 'M', modelId: 'm', modelVersion: 'V_1-0-0' },
        elements: [
          {
            id: 'e1',
            concept: 'Fleet',
            name: 'E1',
            fields: {},
            hash: '0123456789abcdef',
            citations: { sources: entries },
          },
        ],
        matrices: [],
      },
    })
    document.defaultView.HTMLDialogElement.prototype.showModal ||= function () {
      this.setAttribute('open', '')
    }
    openCitation(openElementCard(document))
    const dialog = document.getElementById('nn-citation-dialog')
    assert.ok(dialog, 'dialog opened')
    assert.equal(dialog.querySelector('a'), null)
  })
})
