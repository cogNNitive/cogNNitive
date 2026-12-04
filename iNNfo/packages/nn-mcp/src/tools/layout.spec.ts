import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { checkWorkspace } from './check-workspace'
import { validateKnowledge } from './validate'
import { rmWithRetry } from '../../test/helpers/fs-retry'

/**
 * `check_domain.layout` (distributed-storage S4a, design A12/A14).
 *
 * The fixture is deliberately self-contained: a LOCAL bluepriNNt under `specs/`
 * that declares `Shelf` as a distributed container and `Book` as a distributed
 * concept stored at `{container}/assets/{slug}/`. `loadDeclarations` reads it
 * through the model's workspace-relative `parent_spec.url`, so no network is
 * needed and the storage declarations are real rather than mocked.
 */
const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-layout-s4a')
const specsDir = join(rootDir, 'specs')
const blueprintsDir = join(specsDir, 'bluepriNNts')
const modelsDir = join(rootDir, 'models')
const shelfDir = join(modelsDir, 'shelf')

const BLUEPRINT_REL = 'specs/bluepriNNts/TestLab_V_0-1-0_NN.md'

const BOOK_BLUEPRINT = [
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
  '## NN Concept Definition: Preset',
  'type:: list',
  '',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: status',
  'concept:: Book',
  'type:: select',
  'options:: [draft, delivered, archived]',
  'transitions:: {"": ["draft"], "draft": ["delivered", "archived"], "delivered": ["draft", "archived"], "archived": []}',
  '',
].join('\n')

const SHELF_BLUEPRINT_REL = BLUEPRINT_REL

/** Level 0/1 the bluepriNNt pins, so `validate_knowledge` resolves the chain locally. */
const LEVEL0_CONTENT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 0',
  'title: "defiNNe"',
  '---',
  '',
].join('\n')
const LEVEL1_CONTENT = [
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

async function writeChain(): Promise<void> {
  await writeFile(join(specsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
  await writeFile(join(specsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
}

/** A `Shelf` instance model — the container a `Book` instance hangs from. */
function shelfModel(slug: string): string {
  return [
    '---',
    'level: 3',
    `title: "Shelf ${slug}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    '  name: "TestLab_V_0-1-0"',
    `  url: "${SHELF_BLUEPRINT_REL}"`,
    '---',
    '',
    '# NN Shelf',
    '',
    `## NN Shelf: ${slug}`,
    '',
  ].join('\n')
}

function bookModel(options: {
  title: string
  version?: string
  shelf?: string
  body?: string
  /** `status::` of the Book element; pairs with the `transitions::` the blueprint declares. */
  status?: string
}): string {
  const slug = options.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return [
    '---',
    'level: 3',
    `title: "${options.title}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    `  name: "TestLab_V_0-1-0"`,
    `  url: "${BLUEPRINT_REL}"`,
    '---',
    '',
    '# NN Shelf',
    '',
    options.shelf ? `## NN Shelf: ${options.shelf}\n` : '',
    '# NN Book',
    '',
    options.body ?? `## NN Book: ${slug}\n${options.status ? `status:: ${options.status}\n` : ''}`,
    '',
  ].join('\n')
}

/** A model pinning a DIFFERENT version of the same bluepriNNt name (skew fixture). */
function bookModelPinning(version: string, title: string): string {
  return bookModel({ title }).replace('name: "TestLab_V_0-1-0"', `name: "TestLab_${version}"`)
}

async function write(relPath: string, content: string): Promise<string> {
  const abs = join(rootDir, relPath)
  await mkdir(join(abs, '..'), { recursive: true })
  await writeFile(abs, content, 'utf-8')
  return abs
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

describe('check_domain layout (distributed-storage S4a)', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as unknown as Response)
    await rmWithRetry(rootDir)
    await mkdir(blueprintsDir, { recursive: true })
    await mkdir(modelsDir, { recursive: true })
    await writeChain()
    await writeFile(join(blueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await rmWithRetry(rootDir)
  })

  it('is present, carries no collisions field, and reports a skew as an error with meta', async () => {
    await write('shelves/fiction/assets/intro/intro_TestLab_NN.md', bookModel({ title: 'Intro' }))
    await write('shelves/x/assets/one/one_TestLab_NN.md', bookModelPinning('V_0-2-0', 'One'))

    const report = await checkWorkspace(rootDir, { offline: true })

    expect('collisions' in report).toBe(false)
    expect(report.layout.ok).toBe(false)
    const skew = report.layout.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')
    expect(skew).toHaveLength(1)
    expect(skew[0].severity).toBe('error')
    expect(skew[0].meta?.blueprint).toBe('TestLab')
    const versions = skew[0].meta?.versions as Array<{ version: string; count: number }>
    expect(versions.map((v) => v.version).sort()).toEqual(['V_0-1-0', 'V_0-2-0'])
    expect(skew[0].paths).toHaveLength(2)
  })

  it('is ok when every model of a bluepriNNt shares one pin', async () => {
    await write('shelves/fiction/fiction_TestLab_NN.md', shelfModel('fiction'))
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write('shelves/fiction/assets/intro/intro_TestLab_NN.md', bookModel({ title: 'Intro' }))
    await write('shelves/x/assets/one/one_TestLab_NN.md', bookModel({ title: 'One' }))

    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.layout.ok).toBe(true)
    expect(report.layout.diagnostics).toEqual([])
  })

  it('is ok when the only model on an older pin is archived (web#38)', async () => {
    // One live model on the installed version and one ARCHIVED model keeping the bluepriNNt
    // it shipped under: an archived model is history, not a version to reconcile.
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write('shelves/x/assets/live/live_TestLab_NN.md', bookModel({ title: 'Live' }))
    await write(
      'shelves/x/assets/shipped/shipped_TestLab_NN.md',
      bookModelPinning('V_0-2-0', 'Shipped').replace(
        `## NN Book: shipped\n`,
        `## NN Book: shipped\nstatus:: archived\n`,
      ),
    )

    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.layout.ok).toBe(true)
    expect(report.layout.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')).toEqual([])
  })
  it('stays silent when every model of a bluepriNNt is archived', async () => {
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write(
      'shelves/x/assets/old/old_TestLab_NN.md',
      bookModel({ title: 'Old', status: 'archived' }),
    )
    await write(
      'shelves/x/assets/older/older_TestLab_NN.md',
      bookModelPinning('V_0-2-0', 'Older').replace(
        `## NN Book: older\n`,
        `## NN Book: older\nstatus:: archived\n`,
      ),
    )

    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.layout.ok).toBe(true)
    expect(report.layout.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')).toEqual([])
  })

  it('reports skew between two LIVE models even with an archive present', async () => {
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write('shelves/x/assets/live/live_TestLab_NN.md', bookModel({ title: 'Live' }))
    await write(
      'shelves/x/assets/shipped/shipped_TestLab_NN.md',
      bookModelPinning('V_0-2-0', 'Shipped').replace(
        `## NN Book: shipped\n`,
        `## NN Book: shipped\nstatus:: archived\n`,
      ),
    )
    await write('shelves/x/assets/other/other_TestLab_NN.md', bookModelPinning('V_0-3-0', 'Other'))

    const report = await checkWorkspace(rootDir, { offline: true })
    const skew = report.layout.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')
    expect(skew).toHaveLength(1)
    expect(skew[0].paths).not.toContain('shelves/x/assets/shipped/shipped_TestLab_NN.md')
  })


  it('keeps a delivered model in the skew: delivered is not terminal (web#38)', async () => {
    // The fixture blueprint declares delivered -> draft, archived, exactly as coNNtent does.
    // A delivered episode can be reopened, so its pin is a version to reconcile.
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write('shelves/x/assets/live/live_TestLab_NN.md', bookModel({ title: 'Live' }))
    await write(
      'shelves/x/assets/shipped/shipped_TestLab_NN.md',
      bookModelPinning('V_0-2-0', 'Shipped').replace(
        `## NN Book: shipped\n`,
        `## NN Book: shipped\nstatus:: delivered\n`,
      ),
    )

    const report = await checkWorkspace(rootDir, { offline: true })
    const skew = report.layout.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')
    expect(skew).toHaveLength(1)
    expect(skew[0].paths).toContain('shelves/x/assets/shipped/shipped_TestLab_NN.md')
  })

  it('reports PLACEMENT_MISMATCH with the expected folder and the fix', async () => {
    await write('shelves/x/x_TestLab_NN.md', shelfModel('x'))
    await write('shelves/x/books/intro/intro_TestLab_NN.md', bookModel({ title: 'Intro' }))

    const report = await checkWorkspace(rootDir, { offline: true })
    const placement = report.layout.diagnostics.filter((d) => d.code === 'PLACEMENT_MISMATCH')
    expect(placement).toHaveLength(1)
    expect(placement[0].severity).toBe('error')
    expect(placement[0].message).toContain('shelves/x/assets/intro/')
    expect(placement[0].paths).toEqual(['shelves/x/books/intro/intro_TestLab_NN.md'])
  })

  it('names every path of a duplicated model id', async () => {
    await write('a/dup_TestLab_NN.md', bookModel({ title: 'A' }))
    await write('b/dup_TestLab_NN.md', bookModel({ title: 'B' }))

    const report = await checkWorkspace(rootDir, { offline: true })
    const dup = report.layout.diagnostics.filter((d) => d.code === 'DUPLICATE_MODEL_ID')
    expect(dup).toHaveLength(1)
    expect(dup[0].paths).toHaveLength(2)
    expect(dup[0].message).toContain('a/dup_TestLab_NN.md')
    expect(dup[0].message).toContain('b/dup_TestLab_NN.md')
  })

  it('a domaiNN pinning a non-declaring bluepriNNt has no placement findings', async () => {
    await mkdir(join(blueprintsDir, 'plain'), { recursive: true })
    await writeFile(
      join(blueprintsDir, 'plain', 'spec_NN.md'),
      BOOK_BLUEPRINT.replace('storage:: distributed\nplacement:: shelves/{slug}/', '')
        .replace('storage:: distributed\nplacement:: {container}/assets/{slug}/', '')
        .replace('container:: Shelf\n', ''),
      'utf-8',
    )
    await write(
      'loose/intro_TestLab_NN.md',
      bookModel({ title: 'Intro' })
        .replace('name: "TestLab_V_0-1-0"', 'name: "plain_V_0-1-0"')
        .replace(`url: "${BLUEPRINT_REL}"`, 'url: "specs/bluepriNNts/plain/spec_NN.md"'),
    )

    const report = await checkWorkspace(rootDir, { offline: true })
    const placementCodes = report.layout.diagnostics
      .filter((d) => d.paths.some((p) => p.includes('loose/')))
      .map((d) => d.code)
    expect(placementCodes).toEqual([])
  })

  it('caps layout.diagnostics at 25 under summaryOnly and never touches the fixtures', async () => {
    const paths: string[] = []
    for (let i = 0; i < 30; i++) {
      const rel = `shelves/x/assets/v${String(i).padStart(2, '0')}/v${String(i).padStart(2, '0')}_TestLab_NN.md`
      paths.push(await write(rel, bookModel({ title: `Book ${i}` })))
      await write(
        `shelves/x/assets/v${String(i).padStart(2, '0')}/wrong_name_NN.md`,
        bookModel({ title: `Wrong ${i}` }),
      )
    }
    const before = sha256(await readFile(paths[0], 'utf-8'))

    const full = await checkWorkspace(rootDir, { offline: true })
    expect(full.layout.diagnostics.length).toBeGreaterThan(25)
    expect(full.layoutTruncated).toBeUndefined()

    const summary = await checkWorkspace(rootDir, { offline: true, summaryOnly: true })
    expect(summary.layout.diagnostics).toHaveLength(25)
    expect(summary.layoutTruncated).toBe(true)
    expect(summary.truncated).toBe(true)
    expect(summary.layout.ok).toBe(false)

    expect(sha256(await readFile(paths[0], 'utf-8'))).toBe(before)
  }, 60000)
})

describe('validate_knowledge and layout (distributed-storage S4a)', () => {
  beforeEach(async () => {
    vi.restoreAllMocks()
    vi.spyOn(global, 'fetch').mockResolvedValue({ ok: false } as unknown as Response)
    await rmWithRetry(rootDir)
    await mkdir(blueprintsDir, { recursive: true })
    await mkdir(modelsDir, { recursive: true })
    await writeChain()
    await writeFile(join(blueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await rmWithRetry(rootDir)
  })

  it('a single-file pass reports its own placement error and stays silent about skew', async () => {
    await write('shelves/x/books/intro/intro_TestLab_NN.md', bookModel({ title: 'Intro' }))
    await write('shelves/x/assets/one/one_TestLab_NN.md', bookModelPinning('V_0-2-0', 'One'))

    // The misplaced model's own id: the file name is an instance name, so the
    // index addresses it by slug rather than by path.
    const result = await validateKnowledge(rootDir, 'x/intro', undefined, undefined, false, {
      checkFreshness: false,
    })
    const codes = [...result.errors, ...result.warnings].map((d) => d.code)
    expect(codes).toContain('PLACEMENT_MISMATCH')
    expect(codes).not.toContain('BLUEPRINT_VERSION_SKEW')
  })

  it('workspace mode files the skew against the model it names', async () => {
    await write('shelves/x/assets/intro/intro_TestLab_NN.md', bookModel({ title: 'Intro' }))
    await write('shelves/x/assets/one/one_TestLab_NN.md', bookModelPinning('V_0-2-0', 'One'))

    const result = await validateKnowledge(rootDir, 'x/intro', undefined, undefined, true, {
      checkFreshness: false,
    })
    const skew = [...result.errors, ...result.warnings].filter(
      (d) => d.code === 'BLUEPRINT_VERSION_SKEW',
    )
    expect(skew).toHaveLength(1)
    expect(skew[0].filePath).toContain('intro_TestLab_NN.md')
  })

  it('a duplicated identity is reported by check_domain only', async () => {
    await write('a/dup_TestLab_NN.md', bookModel({ title: 'A' }))
    await write('b/dup_TestLab_NN.md', bookModel({ title: 'B' }))

    const single = await validateKnowledge(
      rootDir,
      'a/dup_TestLab_NN.md',
      undefined,
      undefined,
      false,
      {
        checkFreshness: false,
      },
    )
    expect([...single.errors, ...single.warnings].map((d) => d.code)).not.toContain(
      'DUPLICATE_MODEL_ID',
    )

    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.layout.diagnostics.map((d) => d.code)).toContain('DUPLICATE_MODEL_ID')
  })
})
