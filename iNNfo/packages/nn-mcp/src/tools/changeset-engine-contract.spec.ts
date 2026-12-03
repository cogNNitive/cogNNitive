import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import {
  computeProposalSha,
  findScopeChain,
  parseKnowledge,
  serializeChangeset,
  type ChangeItem,
} from '@cognnitive/nn-core'
import { applyChange } from './apply-change'
import { buildNodeDomainIndex } from './domain-index'
import { listKnowledge } from './list-read'
import { validateKnowledge } from './validate'
import { rmWithRetry } from '../../test/helpers/fs-retry'

/**
 * The contract a model created by `add_model` must satisfy immediately:
 * the engine that reads it sees real values, one element per slug, stable
 * ids, a scope anchor where the concept is a container, and no silent loss.
 *
 * Each test below is one defect reproduced against the TestLab shape.
 */

const root = join(import.meta.dirname!, '..', '..', 'temp-test-engine-contract')
const changesDir = join(root, 'changes')
const specsDir = join(root, 'specs')
const blueprintsDir = join(specsDir, 'bluepriNNts')
const knowledgeDir = join(root, 'kNNowledge')

const BP_NAME = 'TestLab_V_0-1-0'
const BP_REL = 'specs/bluepriNNts/TestLab_V_0-1-0_NN.md'

const LEVEL0 = ['---', 'spec_version: "V_0-1-0"', 'level: 0', 'title: "defiNNe"', '---', ''].join(
  '\n',
)

const LEVEL1 = [
  '---',
  'spec_version: "V_0-7-0"',
  'level: 1',
  'title: "iNNfo"',
  'parent_spec:',
  '  name: "defiNNe_V_0-1-0"',
  '  url: "specs/defiNNe_V_0-1-0_NN.md"',
  '---',
  '',
].join('\n')

/** Shelf is the container of Book; both are distributed. The rest are compact. */
const BLUEPRINT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 2',
  'title: "TestLab"',
  'parent_spec:',
  '  name: "iNNfo_V_0-7-0"',
  '  url: "specs/iNNfo_V_0-7-0_NN.md"',
  '---',
  '',
  '# NN Concept Definition',
  '',
  '## NN Concept Definition: Shelf',
  'type:: list',
  'storage:: distributed',
  'placement:: shelves/{slug}/',
  '',
  '## NN Concept Definition: Book',
  'type:: list',
  'container:: Shelf',
  'storage:: distributed',
  'placement:: {container}/volumes/{slug}/',
  '',
  '## NN Concept Definition: Chapter',
  'type:: list',
  '',
  '## NN Concept Definition: Chrome',
  'type:: list',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: title',
  'concept:: [Book, Shelf]',
  'type:: string',
  '',
  '## NN Field Definition: description',
  'concept:: Book',
  'type:: markdown_inline',
  '',
  '## NN Field Definition: presets',
  'concept:: [Book, Shelf]',
  'type:: select',
  'multiple:: true',
  '',
  '## NN Field Definition: script',
  'concept:: Book',
  'type:: file',
  '',
  '## NN Field Definition: language',
  'concept:: [Book, Shelf]',
  'type:: string',
  '',
  '## NN Field Definition: caption',
  'concept:: [Chapter, Chrome]',
  'type:: string',
  '',
].join('\n')

function change(id: string, item: Omit<ChangeItem, 'id' | 'evidence'>): ChangeItem {
  return { id, evidence: 'decision', ...item } as ChangeItem
}

let seq = 0

async function applyChanges(items: ChangeItem[], atomic?: boolean) {
  seq += 1
  const name = `contract_${seq}_changes_NN.md`
  const doc = {
    frontmatter: {
      spec_version: 'V_0-4-0',
      level: 3 as const,
      parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-3-0',
      status: 'proposed' as const,
      proposal_sha: computeProposalSha(items, atomic !== undefined ? { atomic } : undefined),
      ...(atomic !== undefined ? { atomic } : {}),
    },
    changes: items,
  }
  await writeFile(join(changesDir, name), serializeChangeset(doc), 'utf-8')
  return applyChange(root, `changes/${name}`)
}

const ADD_SHELF = (target: string, name: string): ChangeItem =>
  change('c-01', {
    op: 'add_model',
    target,
    concept: 'Shelf',
    blueprint_name: BP_NAME,
    blueprint_url: BP_REL,
    name,
  })

const ADD_BOOK = (target: string, name: string): ChangeItem =>
  change('c-01', {
    op: 'add_model',
    target,
    concept: 'Book',
    blueprint_name: BP_NAME,
    blueprint_url: BP_REL,
    name,
  })

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  seq = 0
  await rmWithRetry(root)
  for (const dir of [changesDir, blueprintsDir, knowledgeDir]) await mkdir(dir, { recursive: true })
  await writeFile(join(specsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0, 'utf-8')
  await writeFile(join(specsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1, 'utf-8')
  await writeFile(join(blueprintsDir, 'TestLab_V_0-1-0_NN.md'), BLUEPRINT, 'utf-8')
  // The scope chain climbs to the domaiNN root marker; the engine's own root is explicit.
  await writeFile(
    join(root, 'domaiNN_NN.md'),
    '---\nlevel: 3\ntitle: "Contract domain"\n---\n',
    'utf-8',
  )
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rmWithRetry(root)
})

describe('a model created by add_model is immediately usable (changeset engine contract)', () => {
  it('writes no type placeholder as a field value', async () => {
    const shelf = await applyChanges([ADD_SHELF('ciencia-60', 'Ciencia en 60')])
    expect(shelf.success, JSON.stringify(shelf.errors)).toBe(true)
    const created = await applyChanges([ADD_BOOK('ciencia-60/e01', 'Volume 1')])
    expect(created.success, JSON.stringify(created.errors)).toBe(true)

    const text = await readFile(
      join(root, 'shelves/ciencia-60/volumes/e01/e01_TestLab_NN.md'),
      'utf-8',
    )
    // The engine reads a field value as a fact: a literal `<select>` becomes a preset
    // name and `PresetError` kills the render. An unset field is written as unset.
    expect(text).not.toMatch(/^[a-z_]+:: </m)
    expect(text).not.toContain('presets:: <select>')
    expect(text).not.toContain('description:: <markdown_inline>')
    expect(text).not.toContain('script:: <file>')

    const validated = await validateKnowledge(root, 'ciencia-60/e01', undefined, undefined, false, {
      checkFreshness: false,
    })
    expect(validated.errors).toEqual([])
  })

  it('add_element of the root slug merges into the seeded element instead of a -1 duplicate', async () => {
    const res = await applyChanges([
      ADD_SHELF('ciencia-60', 'Ciencia en 60'),
      change('c-02', {
        op: 'add_element',
        target: 'ciencia-60',
        concept: 'Shelf',
        name: 'Ciencia en 60 segundos',
        slug: 'ciencia-60',
        to: '{"title":"Ciencia en 60 segundos","language":"es"}',
      }),
    ])
    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(res.status).toBe('applied')

    const text = await readFile(join(root, 'shelves/ciencia-60/ciencia-60_TestLab_NN.md'), 'utf-8')
    const model = parseKnowledge(text)
    const shelf = model.elements.get('Shelf') ?? []
    expect(shelf).toHaveLength(1)
    expect(shelf[0]!.slug).toBe('ciencia-60')
    // The first element is the one a reader takes: it must carry the real values.
    expect(shelf[0]!.fields.title).toBe('Ciencia en 60 segundos')
    expect(shelf[0]!.fields.language).toBe('es')
    expect(text).not.toContain('ciencia-60-1')
  })

  it('reports every dropped operation in errors instead of a bare partially_applied', async () => {
    const res = await applyChanges(
      [
        ADD_SHELF('ciencia-60', 'Ciencia en 60'),
        // A precondition that cannot hold: this change is dropped, which must be reported.
        change('c-02', {
          op: 'update_field',
          target: 'ciencia-60@ciencia-60&title',
          from: 'not the current value',
          to: 'Lost',
        }),
      ],
      false,
    )

    expect(res.status).toBe('partially_applied')
    expect(res.appliedCount).toBe(1)
    expect(res.conflictedCount).toBe(1)
    expect(res.errors).toBeDefined()
    expect(res.errors!.length).toBe(res.conflictedCount)
    const lost = res.errors!.find((e) => e.code === 'PRECONDITION_FAILED')
    expect(lost, JSON.stringify(res.errors)).toBeDefined()
    expect(lost!.message).toMatch(/PRECONDITION_FAILED/i)
    expect(lost!.code).toBe('PRECONDITION_FAILED')
  })

  it('a second add_element of a distributed concept merges into its root (no registry)', async () => {
    const shelf = await applyChanges([ADD_SHELF('ciencia-60', 'Ciencia en 60')])
    expect(shelf.success, JSON.stringify(shelf.errors)).toBe(true)
    const res = await applyChanges([ADD_BOOK('ciencia-60/e01', 'Volume 1')])
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const second = await applyChanges([
      change('c-01', {
        op: 'add_element',
        target: 'ciencia-60/e01',
        concept: 'Book',
        name: 'Volume 1',
        slug: 'e01',
        to: '{"language":"es"}',
      }),
    ])
    expect(second.success, JSON.stringify(second.errors)).toBe(true)

    const text = await readFile(
      join(root, 'shelves/ciencia-60/volumes/e01/e01_TestLab_NN.md'),
      'utf-8',
    )
    expect(parseKnowledge(text).elements.get('Book')).toHaveLength(1)
    expect(text).toContain('language:: es')

    const { index } = await buildNodeDomainIndex(root)
    expect(index.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  })

  it('keeps the model id stable when a child instance is created under it', async () => {
    const first = await applyChanges([ADD_SHELF('ciencia-60', 'Ciencia en 60')])
    expect(first.success, JSON.stringify(first.errors)).toBe(true)
    const before = (await listKnowledge(root)).find((m) =>
      m.path.endsWith('ciencia-60_TestLab_NN.md'),
    )
    expect(before?.id).toBe('ciencia-60')

    const child = await applyChanges([ADD_BOOK('ciencia-60/e01', 'Volume 1')])
    expect(child.success, JSON.stringify(child.errors)).toBe(true)
    const after = (await listKnowledge(root)).find((m) =>
      m.path.endsWith('ciencia-60_TestLab_NN.md'),
    )
    expect(after?.id).toBe(before?.id)

    // The id the caller already has still resolves.
    const reused = await applyChanges([
      change('c-01', {
        op: 'add_element',
        target: 'ciencia-60',
        concept: 'Chrome',
        name: 'es',
        slug: 'es',
        to: '{"caption":"Built"}',
      }),
    ])
    expect(reused.success, JSON.stringify(reused.errors)).toBe(true)
  })

  it('writes the scope marker when add_model creates a container concept', async () => {
    const shelf = await applyChanges([ADD_SHELF('ciencia-60', 'Ciencia en 60')])
    expect(shelf.success, JSON.stringify(shelf.errors)).toBe(true)
    const shelfText = await readFile(
      join(root, 'shelves/ciencia-60/ciencia-60_TestLab_NN.md'),
      'utf-8',
    )
    const shelfModel = parseKnowledge(shelfText)
    expect(shelfModel.frontmatter.scope).toBe(true)

    // The folder is now a scope: the engine that reads the volume resolves it.
    const chain = findScopeChain(join(root, 'shelves/ciencia-60/volumes/e01'))
    expect(chain.ok).toBe(true)
    if (chain.ok) {
      expect(chain.chain.links.map((l) => l.dir)).toContain('shelves/ciencia-60')
    }

    // A non-container instance is not an anchor: the marker is not sprayed everywhere.
    const book = await applyChanges([ADD_BOOK('ciencia-60/e01', 'Volume 1')])
    expect(book.success, JSON.stringify(book.errors)).toBe(true)
    const bookModel = parseKnowledge(
      await readFile(join(root, 'shelves/ciencia-60/volumes/e01/e01_TestLab_NN.md'), 'utf-8'),
    )
    expect(bookModel.frontmatter.scope).toBeUndefined()
  })
})
