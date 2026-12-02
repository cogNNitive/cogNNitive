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
