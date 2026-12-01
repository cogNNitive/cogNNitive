import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { queryUnits } from './query-units'
import { listKnowledge } from './list-read'
import { rmWithRetry } from '../../test/helpers/fs-retry'

/**
 * Distributed collections (distributed-storage S5a):
 * `query_units` answers `collection:<Concept>?...` across every instance, and
 * `list_knowledge` exposes the same collection with storage.
 *
 * Fixture: one Shelf container, one Book instance per shelf, a Chapter element
 * inside each Book. Books are `published`/`draft` so a filter can select.
 */
const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-collections')
const specsDir = join(rootDir, 'specs')
const blueprintsDir = join(specsDir, 'bluepriNNts')
const BP = 'specs/bluepriNNts/TestLab_V_0-1-0_NN.md'

const BLUEPRINT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 2',
  'title: "Book"',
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
  'placement:: {container}/assets/{slug}/',
  '',
  '## NN Concept Definition: Chapter',
  'type:: list',
  '',
].join('\n')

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

function frontmatter(title: string): string[] {
  return [
    '---',
    'level: 3',
    `title: "${title}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    '  name: "TestLab_V_0-1-0"',
    `  url: "${BP}"`,
    '---',
    '',
  ]
}

function shelfModel(slug: string): string {
  return [...frontmatter(`Shelf ${slug}`), '# NN Shelf', '', `## NN Shelf: ${slug}`, ''].join(
    '\n',
  )
}

function bookModel(slug: string, status: string, chapterSlug = '00-opening'): string {
  return [
    ...frontmatter(`Book ${slug}`),
    '# NN Book',
    '',
    `## NN Book: ${slug}`,
    `status:: ${status}`,
    '',
    '# NN Chapter',
    '',
    `## NN Chapter: ${chapterSlug}`,
    `slug:: ${chapterSlug}`,
    `status:: ${status}`,
    '',
  ].join('\n')
}

async function write(relPath: string, content: string): Promise<void> {
  const abs = join(rootDir, relPath)
  await mkdir(join(abs, '..'), { recursive: true })
  await writeFile(abs, content, 'utf-8')
}

async function buildDomain(): Promise<void> {
  await write(BP, BLUEPRINT)
  await write('specs/iNNfo_V_0-7-0_NN.md', LEVEL1)
  await write('specs/defiNNe_V_0-1-0_NN.md', LEVEL0)
  await write(
    'shelves/fiction/fiction_TestLab_NN.md',
    shelfModel('fiction'),
  )
  await write('shelves/poetry/poetry_TestLab_NN.md', shelfModel('poetry'))
  await write(
    'shelves/fiction/assets/dune/dune_TestLab_NN.md',
    bookModel('dune', 'published'),
  )
  await write(
    'shelves/fiction/assets/intro/intro_TestLab_NN.md',
    bookModel('intro', 'draft'),
  )
  await write(
    'shelves/poetry/assets/intro/intro_TestLab_NN.md',
    bookModel('intro', 'published'),
  )
}

describe('query_units over a collection (distributed-storage S5a)', () => {
  beforeEach(async () => {
    await rmWithRetry(rootDir)
    await buildDomain()
  })

  afterEach(async () => {
    await rmWithRetry(rootDir)
  })

  it("filters across a concept's instances and returns the matching owners", async () => {
    const result = await queryUnits(rootDir, 'collection:Book?status=published')
    expect(result.diagnostics).toEqual([])
    const owners = result.uris.map((uri) => uri.split('@')[0])
    expect(owners).toEqual(['fiction/dune', 'poetry/intro'])
    expect(result.uris).not.toContain('fiction/intro@dune')
  })

  it('returns full addresses with the owning instance for a compact concept inside instances', async () => {
    const result = await queryUnits(rootDir, 'collection:Chapter?status=published')
    expect(result.diagnostics).toEqual([])
    // Headings keep their human-readable form on the read side (`@## <text>`),
    // and the head is the OWNING instance's id, not a file path.
    expect(result.uris).toEqual([
      'fiction/dune@## NN Chapter: 00-opening',
      'poetry/intro@## NN Chapter: 00-opening',
    ])
  })

  it('projects a field across the collection', async () => {
    const result = await queryUnits(rootDir, 'collection:Book?status=published&status')
    expect(result.values).toEqual(['published', 'published'])
  })

  it('reports an unknown concept instead of returning an empty set', async () => {
    const result = await queryUnits(rootDir, 'collection:NoSuchConcept?status=published')
    expect(result.uris).toEqual([])
    expect(result.diagnostics[0].message).toContain('NoSuchConcept')
  })

  it('still rejects a bare element target mixed with a query', async () => {
    const result = await queryUnits(rootDir, 'fiction/intro@00-opening?status=published')
    expect(result.uris).toEqual([])
    expect(result.diagnostics[0].severity).toBe('error')
  })

  it('gives the same logical result for a compact copy', async () => {
    await write(
      'flat/flat_TestLab_NN.md',
      [
        ...frontmatter('Flat'),
        '# NN Book',
        '',
        '## NN Book: solo',
        'status:: published',
        '',
      ].join('\n'),
    )
    const result = await queryUnits(rootDir, 'collection:Book?status=published')
    const owners = result.uris.map((uri) => uri.split('@')[0])
    expect(owners).toContain('flat_TestLab')
    expect(owners).toContain('poetry/intro')
    expect(owners).toContain('fiction/dune')
  })
})

describe('list_knowledge exposes collections (distributed-storage S5a)', () => {
  beforeEach(async () => {
    await rmWithRetry(rootDir)
    await buildDomain()
  })

  afterEach(async () => {
    await rmWithRetry(rootDir)
  })

  it('lists models sorted by id with their blueprint and storage', async () => {
    const models = await listKnowledge(rootDir)
    const ids = models.map((m) => m.id)
    expect(ids).toEqual([...ids].sort())
    const book = models.find((m) => m.id === 'fiction/dune')
    expect(book).toBeDefined()
    expect(book!.blueprint).toBe('TestLab')
    expect(book!.storage).toEqual({ kind: 'instance', concept: 'Book' })
  })

  it('returns both intro instances with distinct addresses for a collection', async () => {
    const books = await listKnowledge(rootDir, { collection: 'Book' })
    const intros = books.filter((m) => m.id.endsWith('/intro'))
    expect(intros).toHaveLength(2)
    expect(intros.map((m) => m.id)).toEqual(['fiction/intro', 'poetry/intro'])
    expect(new Set(intros.map((m) => m.path)).size).toBe(2)
    expect(
      books.every((m) => m.storage?.kind === 'instance' && m.storage.concept === 'Book'),
    ).toBe(true)
  })

  it('lists a misplaced instance with its placement finding', async () => {
    await write(
      'shelves/fiction/books/stray/stray_TestLab_NN.md',
      bookModel('stray', 'published'),
    )
    const books = await listKnowledge(rootDir, { collection: 'Book' })
    const stray = books.find((m) => m.path.endsWith('stray_TestLab_NN.md'))
    expect(stray).toBeDefined()
    expect(stray!.placement).toBe('PLACEMENT_MISMATCH')
  })
})
