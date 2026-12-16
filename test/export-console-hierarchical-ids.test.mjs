/**
 * test/export-console-hierarchical-ids.test.mjs
 *
 * #606 defect 2: the domain console addresses a model by the domain index id, never by
 * its filename stem. A distributed TestLab book under `shelves/<s>/books/<b>/` is
 * `<s>/<b>` in its element ids and `el.modelId`, so a verdict drafted on one of its
 * chapters exports `target:: <s>/<b>@<chapter>` (what `apply_change` resolves).
 * A compact model keeps its stem id.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { JSDOM } from 'jsdom'

import { writeConsole } from '../scripts/export-console.mjs'
import { decodedModelTextOf } from './helpers/console-slots.mjs'
import { nnConsole, bootConsole } from './helpers/console-boot.mjs'

const BLUEPRINT = path.resolve('test/fixtures/testlab/specs/TestLab_V_0-1-0_spec_NN.md')

const PARENT = `parent_spec:
  name: "TestLab_V_0-1-0"
  url: "https://example.invalid/TestLab/spec_NN.md"`

function domain() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-console-ids-'))
  fs.writeFileSync(
    path.join(root, 'domaiNN_NN.md'),
    '---\nname: "Probe"\nworkspace_id: "probe"\n---\n\n# NN DomaiNN\n',
  )
  // The workspace package tier, so the storage declarations resolve offline.
  const pkg = path.join(root, 'specs', 'bluepriNNts', 'TestLab')
  fs.mkdirSync(path.join(pkg, 'V_0-1-0'), { recursive: true })
  fs.copyFileSync(BLUEPRINT, path.join(pkg, 'spec_NN.md'))
  fs.copyFileSync(BLUEPRINT, path.join(pkg, 'V_0-1-0', 'spec_NN.md'))
  const shelf = path.join(root, 'shelves', 'fiction')
  const book = path.join(shelf, 'books', 'dune')
  fs.mkdirSync(book, { recursive: true })
  fs.writeFileSync(
    path.join(shelf, 'fiction_TestLab_NN.md'),
    `---\nlevel: 3\nscope: true\n${PARENT}\ntitle: "Fiction"\n---\n\n# NN Shelf\n\n## NN Shelf: Fiction\nslug:: fiction\n`,
  )
  fs.writeFileSync(
    path.join(book, 'dune_TestLab_NN.md'),
    `---\nlevel: 3\n${PARENT}\nknowledge_version: "V_0-1-0"\ntitle: "Dune"\n---\n\n# NN Book\n\n## NN Book: Dune\nslug:: dune\nstatus:: draft\n\n# NN Chapter\n\n## NN Chapter: Opening\nslug:: opening\n\nFirst line.\n`,
  )
  return root
}

async function exportedModel(root) {
  await writeConsole({ rootDir: root, scope: 'domain', open: false })
  const html = fs.readFileSync(path.join(root, 'domaiNN_console.html'), 'utf8')
  const dom = new JSDOM(html)
  return JSON.parse(decodedModelTextOf(dom.window.document))
}

test('a distributed book is addressed by its hierarchical id, not its filename stem', async () => {
  const root = domain()
  try {
    const model = await exportedModel(root)
    const chapter = model.elements.find((el) => el.slug === 'opening')
    assert.ok(chapter, 'the chapter is exported')
    assert.equal(chapter.modelId, 'fiction/dune')
    assert.equal(chapter.id, 'fiction/dune@' + chapter.id.split('@').pop())
    const shelf = model.elements.find((el) => el.concept === 'Shelf')
    assert.equal(shelf.modelId, 'fiction', 'a distributed shelf is its slug id')
    for (const el of model.elements) {
      assert.doesNotMatch(
        String(el.modelId),
        /_TestLab$/,
        `${el.id} must not carry a filename stem`,
      )
    }

    // #947: modelSummaries carries storage classification from domainIndex
    const bookSummary = model.meta.models.find((m) => m.id === 'fiction/dune')
    assert.ok(bookSummary, 'book summary present in meta.models')
    assert.deepEqual(bookSummary.storage, {
      kind: 'instance',
      concept: 'Book',
      container: 'fiction',
      slug: 'dune',
    })
    const shelfSummary = model.meta.models.find((m) => m.id === 'fiction')
    assert.ok(shelfSummary, 'shelf summary present in meta.models')
    assert.deepEqual(shelfSummary.storage, {
      kind: 'instance',
      concept: 'Shelf',
      container: null,
      slug: 'fiction',
    })

    // A verdict drafted on that chapter exports a target apply_change accepts.
    const booted = bootConsole({
      model,
      schema: { concepts: [{ name: 'Chapter' }, { name: 'Book' }, { name: 'Shelf' }] },
    })
    booted.res.state.store.addDraft({
      kind: 'verdict',
      knowledge_id: chapter.modelId,
      element_slug: chapter.slug,
      gate: 'editorial',
      verdict: 'approved',
      reviewed_hash: 'a'.repeat(64),
    })
    const res = nnConsole.composeChangesetExport(
      {
        modelTitle: 'Probe',
        modelId: 'probe',
        meta: { changesBlueprintVersion: 'V_0-8-1' },
        store: booted.res.state.store,
      },
      'Ana',
    )
    assert.equal(res.ok, true, res.errors && res.errors.join('; '))
    assert.match(res.text, /^target:: fiction\/dune@opening$/m)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a compact model keeps its stem id', async () => {
  const root = domain()
  try {
    fs.writeFileSync(
      path.join(root, 'notes_NN.md'),
      '---\nlevel: 3\nparent_spec:\n  name: "blank_V_0-1-0"\n  url: "https://example.invalid/blank/spec_NN.md"\ntitle: "Notes"\n---\n\n# NN Note\n\n## NN Note: First\nslug:: first\n',
    )
    const model = await exportedModel(root)
    const note = model.elements.find((el) => el.slug === 'first')
    assert.ok(note, 'the compact model is exported')
    assert.equal(note.modelId, 'notes')
    assert.equal(note.id, 'notes@' + note.id.split('@').pop())

    // #947: compact model carries storage: { kind: 'compact' }
    const noteSummary = model.meta.models.find((m) => m.id === 'notes')
    assert.ok(noteSummary, 'compact model summary present in meta.models')
    assert.deepEqual(noteSummary.storage, { kind: 'compact' })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

/** The sha256 a browser computes for every executable inline script of a page. */
const executableInlineHashes = (html) => {
  const out = new Set()
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (m[2] === undefined) continue
    if (/\ssrc\s*=/i.test(m[1])) continue
    const type = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1])
    const value = type ? (type[1] ?? type[2] ?? type[3]).trim().toLowerCase() : ''
    if (!['', 'text/javascript', 'application/javascript', 'module'].includes(value)) continue
    const text = m[2].replace(/\r\n?/g, '\n').replace(/\0/g, '\uFFFD')
    out.add(createHash('sha256').update(text, 'utf8').digest('base64'))
  }
  return out
}

/** The sha256 tokens of the directive that governs inline script elements. */
const scriptHashTokens = (csp) => {
  const directives = Object.fromEntries(
    csp
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...tokens] = part.split(/\s+/)
        return [name, tokens]
      }),
  )
  const tokens = directives['script-src-elem'] ?? directives['script-src'] ?? []
  return tokens.filter((t) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(t)).map((t) => t.slice(8, -1))
}

test('the exported page CSP authorizes exactly its executable inline scripts, sheets included', async () => {
  const root = domain()
  try {
    // A domain-local sheet that rides the table of the export, next to the bundle and views.
    fs.mkdirSync(path.join(root, 'consoles', 'sheets'), { recursive: true })
    fs.writeFileSync(
      path.join(root, 'consoles', 'sheets', 'probe-sheet.js'),
      "registerSheet({ id: 'probe-sheet', title: 'Probe', mount: function () {} })\n",
    )
    await writeConsole({ rootDir: root, scope: 'domain', open: false })
    const html = fs.readFileSync(path.join(root, 'domaiNN_console.html'), 'utf8')
    assert.match(html, /<script data-nn-sheet="probe-sheet"/, 'the sheet script is inlined')
    const cspMatch = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)
    assert.ok(cspMatch, 'the export carries a Content-Security-Policy meta')
    const tokens = scriptHashTokens(cspMatch[1])
    assert.deepEqual(
      tokens.slice().sort(),
      [...executableInlineHashes(html)].sort(),
      'every sha256 token must hash an executable inline script of the page, and every executable inline script must have its token',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
