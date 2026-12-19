import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  parseChangeset,
  verifyProposalSha,
  computeProposalSha,
  serializeChangeset,
  parseKnowledge,
  changesetLikeOf,
  resolveChangeFacts,
  loadChangeLog,
} from '@cognnitive/nn-core'
import type { ChangeItem } from '@cognnitive/nn-core'
import { proposeChangeset } from './propose-changeset'
import { applyChange } from './apply-change'
import { buildNodeDomainIndex } from './domain-index'
import { validateKnowledge } from './validate'
import { checkWorkspace } from './check-workspace'
import { rmWithRetry } from '../../test/helpers/fs-retry'
import type { ConsoleWriter } from './console-regeneration'

const root = join(import.meta.dirname!, '..', '..', 'temp-test-facts')
const knowledgeDir = join(root, 'kNNowledge')
const changesDir = join(root, 'changes')
const specsDir = join(root, 'specs')
const sourcesDir = join(root, 'sources', 'import')
const consolePath = join(root, 'domaiNN_console.html')

const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-2-0"
blueprint_name: "strategy"
title: "Strategy Template"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Work
type:: list

# NN Field Definition
## NN Field Definition: statement
concept:: Work
type:: string
`

const LIVE_MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "strategy_V_0-2-0"
  url: "specs/strategy_V_0-2-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Strategy"
---

# NN index
* [[Work]]

# NN Work
## NN Work: Vision
slug:: vision
statement:: Accelerate green energy
`

/**
 * A written changeset with every change's execution facts RESOLVED (own value, else
 * the frontmatter's), the way the change log reads them (change-provenance).
 */
function parseResolved(text: string): ReturnType<typeof parseChangeset> {
  const doc = parseChangeset(text)
  const changeset = changesetLikeOf('changes/written_NN.md', doc)
  return {
    ...doc,
    changes: doc.changes.map((change) => {
      const facts = resolveChangeFacts(change, changeset)
      return {
        ...change,
        status: facts.status,
        applied_at: facts.appliedAt,
        batch: facts.batch,
        resolved_target: facts.resolvedTarget,
        evidence_sha256: facts.evidenceSha256 ? [...facts.evidenceSha256] : undefined,
      }
    }),
  }
}

const writer: ConsoleWriter = async () => ({ path: consolePath, status: 'written', opened: false })
const propose = (operations: unknown[], atomic?: boolean) =>
  proposeChangeset(
    root,
    { operations, open: false, ...(atomic === undefined ? {} : { atomic }) },
    { writer },
  )

const UPDATE = {
  op: 'update_field',
  target: 'strategy@vision&statement',
  from: 'Accelerate green energy',
  to: 'Accelerate clean energy',
}

function sha(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

async function readApplied(): Promise<ReturnType<typeof parseChangeset>> {
  const files = await (await import('node:fs/promises')).readdir(changesDir)
  expect(files).toHaveLength(1)
  return parseResolved(await readFile(join(changesDir, files[0]), 'utf-8'))
}

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  await rm(root, { recursive: true, force: true })
  for (const dir of [knowledgeDir, specsDir, sourcesDir, changesDir])
    await mkdir(dir, { recursive: true })
  await writeFile(
    join(specsDir, 'iNNfo_V_0-3-0_NN.md'),
    '---\nspec_version: "V_0-3-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNition_V_0-1-0"\n  url: "specs/defiNNition_V_0-1-0_NN.md"\n---\n',
    'utf-8',
  )
  await writeFile(
    join(specsDir, 'defiNNition_V_0-1-0_NN.md'),
    '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "defiNNition"\n---\n',
    'utf-8',
  )
  await writeFile(join(specsDir, 'strategy_V_0-2-0_NN.md'), BLUEPRINT, 'utf-8')
  await writeFile(join(knowledgeDir, 'strategy_NN.md'), LIVE_MODEL, 'utf-8')
  await writeFile(join(sourcesDir, 'a.md'), '# One\nA body\n', 'utf-8')
  await writeFile(join(sourcesDir, 'b.md'), '# Two\nB body\n', 'utf-8')
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

describe('execution facts at apply', () => {
  it('stamps resolved_target on applied changes only', async () => {
    const proposed = await propose(
      [
        { ...UPDATE, evidence: 'sources/import/a.md' },
        { ...UPDATE, to: 'other', evidence: 'sources/import/a.md' },
      ],
      false,
    )
    expect(proposed.success).toBe(true)
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.success).toBe(true)

    const doc = await readApplied()
    const appliedChange = doc.changes.find((c) => c.id === 'c-01')!
    expect(appliedChange.resolved_target).toBe('strategy@vision&statement')
  })

  it('stamps one evidence sha per entry, in order, and none for unknown', async () => {
    const proposed = await propose([
      { ...UPDATE, evidence: '[sources/import/a.md, sources/import/b.md]' },
    ])
    await applyChange(root, proposed.changeset!)
    const doc = await readApplied()
    expect(doc.changes[0].evidence_sha256).toEqual([sha('# One\nA body\n'), sha('# Two\nB body\n')])
  })

  it('leaves decision and unknown evidence without a sha', async () => {
    const proposed = await propose([
      { ...UPDATE, to: 'by decision', evidence: 'decision' },
      { ...UPDATE, to: 'by unknown', evidence: 'unknown' },
    ])
    await applyChange(root, proposed.changeset!)
    const doc = await readApplied()
    expect(doc.changes.map((c) => c.evidence_sha256)).toEqual([undefined, undefined])
  })

  it('keeps the seal valid after the facts are written back', async () => {
    const proposed = await propose([{ ...UPDATE, evidence: 'sources/import/a.md' }])
    await applyChange(root, proposed.changeset!)
    const doc = await readApplied()
    expect(doc.changes[0].resolved_target).toBe('strategy@vision&statement')
    expect(verifyProposalSha(doc)).toBe(true)
  })

  it('overwrites a resolved_target a proposal pre-carried', async () => {
    const proposed = await propose([
      { ...UPDATE, evidence: 'sources/import/a.md', resolved_target: 'other@x&y' },
    ])
    await applyChange(root, proposed.changeset!)
    const doc = await readApplied()
    expect(doc.changes[0].resolved_target).toBe('strategy@vision&statement')
  })

  it('shares applied_at across the batch and clamps it past the latest applied change', async () => {
    const future = '2099-01-01T00:00:00.000Z'
    await writeFile(
      join(changesDir, 'seed_agent_20261010T120000Z_changes_NN.md'),
      [
        '---',
        'spec_version: "V_0-4-0"',
        'level: 3',
        'parent_spec:',
        '  name: changes',
        '  url: "https://example.test/changes/spec_NN.md"',
        'blueprint_version: "V_0-6-0"',
        'status: applied',
        `applied_at: "${future}"`,
        '---',
        '',
        '# NN Change',
        '',
        '## NN Change: c-01',
        'op:: update_field',
        'target:: strategy@vision&statement',
        'to:: seeded',
        'evidence:: decision',
        `status:: applied`,
        `applied_at:: ${future}`,
      ].join('\n'),
      'utf-8',
    )

    const second = await propose(
      [
        { ...UPDATE, to: 'second', evidence: 'sources/import/a.md' },
        { ...UPDATE, to: 'third', evidence: 'sources/import/a.md' },
      ],
      false,
    )
    await applyChange(root, second.changeset!)
    const doc = parseResolved(await readFile(join(root, second.changeset!), 'utf-8'))
    const times = doc.changes.map((c) => c.applied_at)
    expect(new Set(times).size).toBe(1)
    expect(times[0]! > future).toBe(true)
  })
})

/* ── add_model of a distributed instance (distributed-storage S6a) ───────────
 *
 * A self-contained domaiNN whose local bluepriNNt declares `Shelf` and `Book`
 * as distributed (design A1/A2): `Shelf` is the container stored at
 * `shelves/{slug}/`, a `Book` instance at `{container}/assets/{slug}/`. The
 * placement path is therefore real, not mocked, and no network is needed.
 */
const iRoot = join(import.meta.dirname!, '..', '..', 'temp-test-facts-instance')
const iChangesDir = join(iRoot, 'changes')
const iSpecsDir = join(iRoot, 'specs')
const iBlueprintsDir = join(iSpecsDir, 'bluepriNNts')
const iKnowledgeDir = join(iRoot, 'kNNowledge')
const iShelfDir = join(iRoot, 'shelves', 'fiction')
const VOLUME_REL = 'shelves/fiction/assets/new-volume/new-volume_TestLab_NN.md'

const BOOK_BLUEPRINT_NAME = 'TestLab_V_0-1-0'
const BOOK_BLUEPRINT_REL = 'specs/bluepriNNts/TestLab_V_0-1-0_NN.md'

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
  '## NN Concept Definition: Chapter',
  'type:: list',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: voice',
  'concept:: Chapter',
  'type:: string',
  '',
  '## NN Field Definition: mood',
  'concept:: Chapter',
  'type:: select',
  'options:: [calm, tense]',
  '',
  '## NN Field Definition: related',
  'concept:: Book',
  'type:: reference',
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

const LEVEL0_CONTENT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 0',
  'title: "defiNNe"',
  '---',
  '',
].join('\n')

/** A `Shelf` instance model: the container a `Book` instance hangs from. */
function shelfModel(slug: string, title: string): string {
  return [
    '---',
    'level: 3',
    `title: "${title}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    `  name: "${BOOK_BLUEPRINT_NAME}"`,
    `  url: "${BOOK_BLUEPRINT_REL}"`,
    '---',
    '',
    '# NN Shelf',
    '',
    `## NN Shelf: ${title}`,
    `slug:: ${slug}`,
    '',
  ].join('\n')
}

/** A `Book` instance model holding one `Chapter`. */
function bookModel(
  slug: string,
  title: string,
  chapter: { name: string; slug: string; voice: string },
): string {
  return [
    '---',
    'level: 3',
    `title: "${title}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    `  name: "${BOOK_BLUEPRINT_NAME}"`,
    `  url: "${BOOK_BLUEPRINT_REL}"`,
    '---',
    '',
    '# NN Book',
    '',
    `## NN Book: ${title}`,
    `slug:: ${slug}`,
    '',
    '# NN Chapter',
    '',
    `## NN Chapter: ${chapter.name}`,
    `slug:: ${chapter.slug}`,
    `voice:: ${chapter.voice}`,
    'mood:: calm',
    '',
  ].join('\n')
}

async function writeInstanceFile(rel: string, content: string): Promise<string> {
  const abs = join(iRoot, rel)
  await mkdir(join(abs, '..'), { recursive: true })
  await writeFile(abs, content, 'utf-8')
  return abs
}

async function writeInstanceCs(
  changes: ChangeItem[],
  name = 'instance_changes_NN.md',
): Promise<string> {
  const withEvidence = changes.map((c) =>
    c.evidence === undefined ? { ...c, evidence: 'decision' } : c,
  )
  const doc = {
    frontmatter: {
      spec_version: 'V_0-4-0',
      level: 3 as const,
      parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-6-0',
      status: 'proposed' as const,
      proposal_sha: computeProposalSha(withEvidence),
    },
    changes: withEvidence,
  }
  await writeFile(join(iChangesDir, name), serializeChangeset(doc), 'utf-8')
  return 'changes/' + name
}

const ADD_VOLUME: ChangeItem = {
  id: 'c-01',
  op: 'add_model',
  target: 'fiction/new-volume',
  concept: 'Book',
  blueprint_name: BOOK_BLUEPRINT_NAME,
  blueprint_url: BOOK_BLUEPRINT_REL,
  name: 'New Volume',
}

async function applyInstance(changes: ChangeItem[], name?: string) {
  const cs = await writeInstanceCs(changes, name)
  return applyChange(iRoot, cs)
}

describe('batch-wide execution facts are written once (change-provenance)', () => {
  const FACT_KEYS = [
    'applied_at',
    'batch',
    'status',
    'resolution',
    'resolved_target',
    'evidence_sha256',
  ] as const

  it('writes the facts in the frontmatter and none on the changes', async () => {
    const proposed = await proposeChangeset(
      root,
      {
        operations: [
          { ...UPDATE, from: undefined, to: 'one', evidence: 'sources/import/a.md' },
          { ...UPDATE, from: undefined, to: 'two', evidence: 'sources/import/a.md' },
          { ...UPDATE, from: undefined, to: 'three', evidence: 'sources/import/a.md' },
        ],
        author: 'juan',
        open: false,
      },
      { writer },
    )
    expect(proposed.success, JSON.stringify(proposed.errors)).toBe(true)
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.status).toBe('applied')

    const text = await readFile(join(root, proposed.changeset!), 'utf-8')
    const raw = parseChangeset(text)
    const stem = proposed
      .changeset!.split('/')
      .pop()!
      .replace(/_NN\.md$/, '')
    expect(raw.frontmatter.status).toBe('applied')
    expect(raw.frontmatter.batch).toBe(stem)
    expect(raw.frontmatter.applied_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    expect(raw.frontmatter.evidence_sha256).toEqual({
      'sources/import/a.md': sha('# One\nA body\n'),
    })
    for (const change of raw.changes) {
      for (const key of FACT_KEYS) expect(change[key], `${change.id}.${key}`).toBeUndefined()
    }
    expect(verifyProposalSha(raw)).toBe(true)

    const log = loadChangeLog(root)
    expect(log.all).toHaveLength(3)
    for (const change of log.all) {
      expect(change).toMatchObject({
        appliedAt: raw.frontmatter.applied_at,
        batch: stem,
        status: 'applied',
        author: 'juan',
        resolvedTarget: 'strategy@vision&statement',
        evidenceSha256: [sha('# One\nA body\n')],
      })
    }
  })

  it('keeps on the change only the facts that differ', async () => {
    const proposed = await proposeChangeset(
      root,
      {
        operations: [
          { ...UPDATE, from: 'not the current value', to: 'x', evidence: 'decision' },
          {
            op: 'update_field',
            target: 'strategy@Vision&statement',
            to: 'y',
            evidence: 'decision',
          },
        ],
        atomic: false,
        open: false,
      },
      { writer },
    )
    const applied = await applyChange(root, proposed.changeset!)
    expect(applied.status).toBe('partially_applied')
    const raw = parseChangeset(await readFile(join(root, proposed.changeset!), 'utf-8'))
    const [conflicted, resolved] = raw.changes
    expect(conflicted!.status).toBe('conflict')
    expect(conflicted!.resolution).toMatch(/PRECONDITION_FAILED/)
    expect(resolved!.status).toBe('applied')
    expect(resolved!.resolved_target).toBe('strategy@vision&statement')
    expect(resolved!.resolution).toBeUndefined()
    for (const change of raw.changes) {
      expect(change.applied_at).toBeUndefined()
      expect(change.batch).toBeUndefined()
    }
  })
})

describe('add_model of a distributed instance (distributed-storage S6a)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(iRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(iRoot)
    for (const dir of [iChangesDir, iBlueprintsDir, iKnowledgeDir, iShelfDir]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(iSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(iSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'plain_V_0-1-0_NN.md'), PLAIN_BLUEPRINT, 'utf-8')
    await writeFile(
      join(iShelfDir, 'fiction_TestLab_NN.md'),
      shelfModel('fiction', 'Fiction'),
      'utf-8',
    )
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(iRoot)
  })

  it('creates the model at its placement path with the root element and no kNNowledge file', async () => {
    const res = await applyInstance([ADD_VOLUME])

    expect(res.success).toBe(true)
    expect(res.status).toBe('applied')
    expect(existsSync(join(iRoot, VOLUME_REL))).toBe(true)
    // Not written under kNNowledge/, and the folder there is never required.
    expect(await readdir(iKnowledgeDir)).toEqual([])
    expect(res.errors).toBeUndefined()

    const created = parseKnowledge(await readFile(join(iRoot, VOLUME_REL), 'utf-8'))
    const books = created.elements.get('Book') ?? []
    expect(books).toHaveLength(1)
    expect(books[0]!.slug).toBe('new-volume')
    expect(books[0]!.slugExplicit).toBe(true)
    expect(books[0]!.name).toBe('New Volume')
    expect(created.frontmatter.title).toBe('New Volume')

    const validated = await validateKnowledge(
      iRoot,
      'fiction/new-volume',
      undefined,
      undefined,
      false,
      {
        checkFreshness: false,
      },
    )
    expect(validated.errors).toEqual([])
    expect(validated.valid).toBe(true)

    // A created model records its result version only.
    expect(res.models!['fiction/new-volume']).toEqual({
      result_version: String(created.frontmatter.knowledge_version),
    })
    const applied = parseResolved(
      await readFile(join(iRoot, 'changes', 'instance_changes_NN.md'), 'utf-8'),
    )
    expect(applied.frontmatter.models!['fiction/new-volume']).not.toHaveProperty('base_version')
    expect(applied.changes[0]!.status).toBe('applied')
    expect(applied.changes[0]!.target).toBe('fiction/new-volume')
  })

  it('does not scaffold a second element of a distributed concept, nor a placeholder row of any other', async () => {
    const res = await applyInstance([ADD_VOLUME])
    expect(res.success).toBe(true)
    const text = await readFile(join(iRoot, VOLUME_REL), 'utf-8')
    // A second `Book` or a `Shelf` element would make the file a registry
    // (two roots, mixed storage): the skeleton holds the root alone, and no
    // other concept gets a seeded `Example <Concept>` row either, because the
    // rows an instance adds later are its own.
    expect(text).not.toContain('Example Book')
    expect(text).not.toContain('Example Shelf')
    expect(text).not.toContain('Example Chapter')
  })

  it('rejects a missing container naming it and writes nothing', async () => {
    const res = await applyInstance([{ ...ADD_VOLUME, target: 'no-such-shelf/intro' }])

    expect(res.success).toBe(false)
    expect(res.errors![0]!.code).toBe('CONTAINER_MISSING')
    expect(res.errors![0]!.message).toContain('no-such-shelf')
    expect(existsSync(join(iRoot, 'shelves', 'no-such-shelf'))).toBe(false)
    expect(existsSync(join(iRoot, 'kNNowledge'))).toBe(true)
    expect(await readdir(iKnowledgeDir)).toEqual([])
  })

  it('accepts a container created earlier in the same changeset', async () => {
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'new-shelf',
        concept: 'Shelf',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'New Shelf',
      },
      { ...ADD_VOLUME, id: 'c-02', target: 'new-shelf/intro', name: 'Intro' },
    ])

    expect(res.success).toBe(true)
    expect(existsSync(join(iRoot, 'shelves/new-shelf/new-shelf_TestLab_NN.md'))).toBe(true)
    expect(existsSync(join(iRoot, 'shelves/new-shelf/assets/intro/intro_TestLab_NN.md'))).toBe(true)
    expect(Object.keys(res.models!).sort()).toEqual(['new-shelf', 'new-shelf/intro'])
  })

  it('rejects an instance created before the container that holds it', async () => {
    const res = await applyInstance([
      { ...ADD_VOLUME, id: 'c-01', target: 'later-shelf/intro' },
      {
        id: 'c-02',
        op: 'add_model',
        target: 'later-shelf',
        concept: 'Shelf',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'Later Shelf',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.errors![0]!.code).toBe('ADD_MODEL_ORDER')
    expect(existsSync(join(iRoot, 'shelves', 'later-shelf'))).toBe(false)
  })

  it('an existing id is a conflict and the file stays byte-identical', async () => {
    const path = await writeInstanceFile(
      'shelves/fiction/assets/dune/dune_TestLab_NN.md',
      bookModel('dune', 'Pepper Mapache', {
        name: '00 Opening',
        slug: '00-opening',
        voice: 'warm',
      }),
    )
    const before = await readFile(path, 'utf-8')

    const res = await applyInstance([
      { ...ADD_VOLUME, target: 'fiction/dune' },
      {
        id: 'c-02',
        op: 'update_field',
        target: 'fiction/dune@00-opening&voice',
        from: 'warm',
        to: 'cold',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.status).toBe('conflict')
    const codes = res.errors!.map((e) => e.code)
    expect(codes).toContain('MODEL_EXISTS')
    expect(codes).toContain('DEPENDS_ON_CONFLICTED_CHANGE')
    expect(await readFile(path, 'utf-8')).toBe(before)
  })

  it('an occupied placement path is a conflict even when it is not a model', async () => {
    // A stale non-model file where the instance would land: the id is free but
    // the path is taken, and add_model never overwrites a file.
    const path = await writeInstanceFile(
      'shelves/fiction/assets/taken/taken_TestLab_NN.md',
      'not a model\n',
    )
    const before = await readFile(path, 'utf-8')

    const res = await applyInstance([{ ...ADD_VOLUME, target: 'fiction/taken' }])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MODEL_EXISTS')
    expect(await readFile(path, 'utf-8')).toBe(before)
  })

  it('a bluepriNNt neither carried nor installed writes nothing', async () => {
    const res = await applyInstance([
      {
        ...ADD_VOLUME,
        blueprint_name: 'ghost_V_0-1-0',
        blueprint_url: 'specs/bluepriNNts/ghost_V_0-1-0_NN.md',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.status).toBe('rejected')
    expect(res.errors![0]!.code).toBe('BLUEPRINT_NOT_INSTALLED')
    expect(existsSync(join(iRoot, 'shelves/fiction/assets/new-volume'))).toBe(false)
  })

  it('a failed persist removes the folders it created', async () => {
    // A directory squatting on the second instance's staging path makes the
    // write throw after the first instance has been persisted.
    await mkdir(join(iShelfDir, 'assets', 'zeta', 'zeta_TestLab.tmp'), { recursive: true })

    const outcome = await applyInstance([
      { ...ADD_VOLUME, id: 'c-01', target: 'fiction/new-a', name: 'New A' },
      { ...ADD_VOLUME, id: 'c-02', target: 'fiction/zeta', name: 'Zeta' },
    ]).then(
      (res) => res,
      (err: unknown) => err as Error,
    )
    if (!(outcome instanceof Error)) expect(outcome.success).toBe(false)

    expect(existsSync(join(iShelfDir, 'assets', 'new-a'))).toBe(false)
    expect(existsSync(join(iShelfDir, 'new-a_TestLab_NN.md'))).toBe(false)
    expect(existsSync(join(iShelfDir, 'zeta_TestLab_NN.md'))).toBe(false)
    // The pre-existing folder the test created is not ours to delete.
    expect(existsSync(join(iShelfDir, 'assets', 'zeta'))).toBe(true)
    expect(existsSync(join(iRoot, 'changes', '.lock'))).toBe(false)
  })

  it('a compact add_model of a bluepriNNt with no distributed concept is unchanged', async () => {
    // iNNtake's bluepriNNts are entirely compact: their models stay under kNNowledge/
    // and keep the scaffold's body: one empty section per concept.
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'acme',
        blueprint_name: PLAIN_BLUEPRINT_NAME,
        blueprint_url: PLAIN_BLUEPRINT_REL,
        name: 'ACME',
      },
    ])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(await readdir(iKnowledgeDir)).toEqual(['acme_plain_NN.md'])
    const text = await readFile(join(iKnowledgeDir, 'acme_plain_NN.md'), 'utf-8')
    // Born with no element: nothing a change did not record (no UNIT_WITHOUT_RECORD).
    expect(text).not.toContain('## NN Note:')
    expect(text).not.toContain('## NN Tag:')
    expect(text).not.toContain('Example')
    expect(existsSync(join(iRoot, 'shelves', 'acme'))).toBe(false)
  })

  it('a compact add_model that mixes two distributed concepts is refused, and writes nothing', async () => {
    // Without `concept` the model is a compact document of every concept, so a
    // bluepriNNt with two distributed concepts would land a single document holding
    // both roots. The apply used to report success and check_domain then rejected the
    // file with MIXED_INSTANCE_MODEL: a model nobody can create validly.
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'acme',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'ACME',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.status).toBe('rejected')
    // The code is the one check_domain would report for the file that was not written.
    expect(res.errors![0]!.code).toBe('MIXED_INSTANCE_MODEL')
    const message = res.errors![0]!.message
    expect(message).toContain('Shelf')
    expect(message).toContain('Book')
    expect(message).toContain('concept')
    expect(await readdir(iKnowledgeDir)).toEqual([])
    expect(existsSync(join(iRoot, 'shelves', 'acme'))).toBe(false)

    // The same proposal WITH the concept applies, and the domain it leaves is clean.
    const named = await applyInstance([{ ...ADD_VOLUME, target: 'fiction/named' }])
    expect(named.success, JSON.stringify(named.errors)).toBe(true)
    const { index } = await buildNodeDomainIndex(iRoot)
    expect(index.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  })

  it('a compact add_model naming its compact concept seeds only that concept (UP-04)', async () => {
    // The `Video Defaults` case: the bluepriNNt has distributed concepts, but the model
    // names a compact one. It used to be refused as MIXED_INSTANCE_MODEL because the
    // scaffold seeded every concept, the distributed ones included.
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'chapters',
        concept: 'Chapter',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'Chapters',
      },
      { id: 'c-02', op: 'add_element', target: 'chapters', concept: 'Chapter', name: 'Opening' },
    ])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    const files = await readdir(iKnowledgeDir)
    expect(files).toHaveLength(1)
    const text = await readFile(join(iKnowledgeDir, files[0]!), 'utf-8')
    expect(text).toMatch(/^## NN Chapter: Opening$/m)
    expect(text).not.toMatch(/^# NN (Shelf|Book)$/m)
    expect(text).not.toContain('Example')
    const { index } = await buildNodeDomainIndex(iRoot)
    expect(index.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  })

  it('a registry of one distributed concept is refused too: it belongs in an instance', async () => {
    // One distributed concept and no other: the scaffold would emit `Example Shelf`
    // into kNNowledge/, which check_domain rejects as
    // DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL. A registry of distributed elements is not
    // a compact model either way, so the change is refused instead of written.
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'registry',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'Registry',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.status).toBe('rejected')
    expect(res.errors![0]!.code).toBe('MIXED_INSTANCE_MODEL')
    expect(await readdir(iKnowledgeDir)).toEqual([])
  })
})

/* ── a scope document is born as one (`scope: true`, no values of its level) ── */

const PLAIN_BOOK_BLUEPRINT = 'plain_V_0-1-0'

describe('add_model of a distributed concept placed inside another (scope document)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(iRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(iRoot)
    for (const dir of [iChangesDir, iBlueprintsDir, iKnowledgeDir, iShelfDir]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(iSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(iSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
    await writeFile(join(iBlueprintsDir, `${PLAIN_BOOK_BLUEPRINT}_NN.md`), PLAIN_BLUEPRINT, 'utf-8')
    await writeFile(
      join(iShelfDir, 'fiction_TestLab_NN.md'),
      shelfModel('fiction', 'Fiction'),
      'utf-8',
    )
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(iRoot)
  })

  it('a Shelf instance carries scope: true, its root element and none of its level values', async () => {
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'new-shelf',
        concept: 'Shelf',
        blueprint_name: BOOK_BLUEPRINT_NAME,
        blueprint_url: BOOK_BLUEPRINT_REL,
        name: 'New Shelf',
      },
    ])
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const rel = 'shelves/new-shelf/new-shelf_TestLab_NN.md'
    const text = await readFile(join(iRoot, rel), 'utf-8')
    const created = parseKnowledge(text)
    expect(created.frontmatter.scope).toBe(true)
    // The identity it declares is its whole content: one Shelf element, no fields.
    const headings = text.split('\n').filter((line) => line.startsWith('## NN '))
    expect(headings).toEqual(['## NN Shelf: New Shelf'])
    expect(created.elements.get('Shelf')?.[0]?.fields).toEqual({})

    // The level values of the Shelf come from the changes that record them.
    const withChapter = await applyInstance(
      [
        {
          id: 'c-02',
          op: 'add_element',
          target: 'new-shelf@Chapter',
          concept: 'Chapter',
          name: 'Opening',
        },
      ],
      'shelf_chapter_changes_NN.md',
    )
    expect(withChapter.success, JSON.stringify(withChapter.errors)).toBe(true)
    const afterChapter = await readFile(join(iRoot, rel), 'utf-8')
    expect(afterChapter).toContain('## NN Chapter: Opening')
    expect(parseKnowledge(afterChapter).frontmatter.scope).toBe(true)

    // A Shelf is the container of Book, never a registry holding one: the index keeps
    // it as an instance model and reports no MIXED_INSTANCE_MODEL for it.
    const { index } = await buildNodeDomainIndex(iRoot)
    expect(index.byId('new-shelf')?.storage.kind).toBe('instance')
    const mixed = index.diagnostics.filter((d) => d.code === 'MIXED_INSTANCE_MODEL')
    expect(mixed).toEqual([])
    expect(index.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
    const workspace = await checkWorkspace(iRoot, { offline: true })
    expect(workspace.layout.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
  })

  it('a Book instance (not a container) is still born with its placeholder fields', async () => {
    const res = await applyInstance([ADD_VOLUME])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    const text = await readFile(join(iRoot, VOLUME_REL), 'utf-8')
    expect(parseKnowledge(text).frontmatter.scope).toBeUndefined()
    expect(text).toContain('## NN Book: New Volume')
    expect(text).toContain('slug:: new-volume')
    // `related` is a reference field: it has no concrete target and stays omitted.
    expect(text).not.toMatch(/^related::/m)
  })

  it('a compact concept is born with an empty section and no scope flag', async () => {
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'add_model',
        target: 'plain-model',
        blueprint_name: PLAIN_BOOK_BLUEPRINT,
        blueprint_url: `specs/bluepriNNts/${PLAIN_BOOK_BLUEPRINT}_NN.md`,
        name: 'Plain Model',
      },
    ])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(existsSync(join(iKnowledgeDir, 'plain-model_plain_NN.md'))).toBe(true)
    const text = await readFile(join(iKnowledgeDir, 'plain-model_plain_NN.md'), 'utf-8')
    expect(parseKnowledge(text).frontmatter.scope).toBeUndefined()
    expect(text).not.toContain('## NN Note:')
    // No stub element, so never a type placeholder as a value either.
    expect(text).not.toContain('body:: <string>')
    expect(text).not.toMatch(/^[a-z_]+:: </m)
  })
})

/* ── targeting and atomicity of instance changes (S6a.3) ─────────────────── */

/** Two Books with the same slug in different shelf: equal stems, distinct ids. */
const PEPPER_REL = 'shelves/fiction/assets/dune/dune_TestLab_NN.md'
const INTRO_A_REL = 'shelves/fiction/assets/intro/intro_TestLab_NN.md'
const INTRO_B_REL = 'shelves/poetry/assets/intro/intro_TestLab_NN.md'

async function writeThreeVideos(): Promise<Record<string, string>> {
  await mkdir(join(iRoot, 'shelves', 'poetry'), { recursive: true })
  await writeFile(
    join(iRoot, 'shelves', 'poetry', 'poetry_TestLab_NN.md'),
    shelfModel('poetry', 'Poetry'),
    'utf-8',
  )
  return {
    pepper: await writeInstanceFile(
      PEPPER_REL,
      bookModel('dune', 'Pepper Mapache', {
        name: '00 Opening',
        slug: '00-opening',
        voice: 'warm',
      }),
    ),
    introA: await writeInstanceFile(
      INTRO_A_REL,
      bookModel('intro', 'Intro', { name: '00 Opening', slug: '00-opening', voice: 'warm' }),
    ),
    introB: await writeInstanceFile(
      INTRO_B_REL,
      bookModel('intro', 'Intro', { name: '00 Opening', slug: '00-opening', voice: 'warm' }),
    ),
  }
}

describe('change targets of instance models (distributed-storage S6a)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(iRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(iRoot)
    for (const dir of [iChangesDir, iBlueprintsDir, iKnowledgeDir, iShelfDir]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(iSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(iSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
    await writeFile(
      join(iShelfDir, 'fiction_TestLab_NN.md'),
      shelfModel('fiction', 'Fiction'),
      'utf-8',
    )
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(iRoot)
  })

  it('updates the placement file and stamps the hierarchical address', async () => {
    const paths = await writeThreeVideos()

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'fiction/dune@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(true)
    expect(await readFile(paths.pepper!, 'utf-8')).toContain('voice:: raspy')
    expect(await readFile(paths.introA!, 'utf-8')).toContain('voice:: warm')
    const doc = parseResolved(await readFile(join(iChangesDir, 'instance_changes_NN.md'), 'utf-8'))
    expect(doc.changes[0]!.resolved_target).toBe('fiction/dune@00-opening&voice')
    expect(res.models!['fiction/dune']).toEqual({
      base_version: 'V_0-1-0',
      result_version: 'V_0-1-1',
    })
  })

  it('an unknown model id is reported with the id and writes no file', async () => {
    const paths = await writeThreeVideos()
    const before = await readFile(paths.pepper!, 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'fiction/missing@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.message).join(' ')).toContain('fiction/missing')
    expect(await readFile(paths.pepper!, 'utf-8')).toBe(before)
  })

  it('a bare slug is reported with both candidates and resolves neither', async () => {
    const paths = await writeThreeVideos()
    const before = await readFile(paths.introA!, 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'intro@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(false)
    const message = res.errors!.map((e) => e.message).join(' ')
    expect(message).toContain('intro')
    expect(message).toContain('poetry/intro')
    expect(message).toContain('fiction/intro')
    expect(await readFile(paths.introA!, 'utf-8')).toBe(before)
  })

  it('rejects a filename stem as a removed form', async () => {
    const paths = await writeThreeVideos()
    const before = await readFile(paths.pepper!, 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'dune_TestLab@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(false)
    const message = res.errors!.map((e) => e.message).join(' ')
    expect(message).toContain('filename stem')
    expect(message).toContain('fiction/dune')
    expect(await readFile(paths.pepper!, 'utf-8')).toBe(before)
  })

  it('a recorded target keeps resolving when a same-slug Book is added elsewhere', async () => {
    const paths = await writeThreeVideos()
    expect(
      (
        await applyInstance([
          {
            id: 'c-01',
            op: 'update_field',
            target: 'poetry/intro@00-opening&voice',
            from: 'warm',
            to: 'raspy',
          },
        ])
      ).success,
    ).toBe(true)

    expect(
      (
        await applyInstance(
          [
            {
              ...ADD_VOLUME,
              id: 'c-01',
              target: 'fiction/dune-two',
              name: 'Pepper Mapache Two',
            },
          ],
          'second_changes_NN.md',
        )
      ).success,
    ).toBe(true)

    expect(await readFile(paths.introB!, 'utf-8')).toContain('voice:: raspy')
    expect(await readFile(paths.introA!, 'utf-8')).toContain('voice:: warm')
    const doc = parseResolved(await readFile(join(iChangesDir, 'instance_changes_NN.md'), 'utf-8'))
    expect(doc.changes[0]!.resolved_target).toBe('poetry/intro@00-opening&voice')
  })

  it('three instances with one invalid write none of them', async () => {
    const paths = await writeThreeVideos()
    // The third file is already outside its bluepriNNt (an undeclared concept), so
    // the whole-file validation of the result fails: nothing may be persisted.
    await writeFile(
      paths.introB!,
      `${await readFile(paths.introB!, 'utf-8')}\n# NN Unicorn\n\n## NN Unicorn: Sparkle\n\n`,
      'utf-8',
    )
    const before = {
      pepper: await readFile(paths.pepper!, 'utf-8'),
      introA: await readFile(paths.introA!, 'utf-8'),
      introB: await readFile(paths.introB!, 'utf-8'),
    }

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'fiction/dune@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
      {
        id: 'c-02',
        op: 'update_field',
        target: 'fiction/intro@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
      {
        id: 'c-03',
        op: 'update_field',
        target: 'poetry/intro@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.status).toBe('rejected')
    expect(res.errors!.map((e) => e.code)).toContain('VALIDATION_FAILED')
    expect(await readFile(paths.pepper!, 'utf-8')).toBe(before.pepper)
    expect(await readFile(paths.introA!, 'utf-8')).toBe(before.introA)
    expect(await readFile(paths.introB!, 'utf-8')).toBe(before.introB)
  })

  it('three valid instances record one entry per id with its own versions', async () => {
    await writeThreeVideos()

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'fiction/dune@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
      {
        id: 'c-02',
        op: 'update_field',
        target: 'fiction/intro@00-opening&voice',
        from: 'warm',
        to: 'breathy',
      },
      {
        id: 'c-03',
        op: 'update_field',
        target: 'poetry/intro@00-opening&voice',
        from: 'warm',
        to: 'flat',
      },
    ])

    expect(res.success).toBe(true)
    expect(Object.keys(res.models!).sort()).toEqual([
      'fiction/dune',
      'fiction/intro',
      'poetry/intro',
    ])
    for (const transition of Object.values(res.models!)) {
      expect(transition.base_version).toBe('V_0-1-0')
      expect(transition.result_version).toBe('V_0-1-1')
    }
  })

  it('a misplaced instance aborts before any write', async () => {
    const misplaced = await writeInstanceFile(
      'shelves/fiction/books/intro/intro_TestLab_NN.md',
      bookModel('intro', 'Intro', { name: '00 Opening', slug: '00-opening', voice: 'warm' }),
    )
    const before = await readFile(misplaced, 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'update_field',
        target: 'fiction/intro@00-opening&voice',
        from: 'warm',
        to: 'raspy',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.message).join(' ')).toContain('PLACEMENT_MISMATCH')
    expect(await readFile(misplaced, 'utf-8')).toBe(before)
  })
})

/* ── move_model of an instance (distributed-storage S6b) ───────────────────
 *
 * One atomic recorded operation: the folder, the file stem and the id agree
 * after the move; recorded targets stay valid through the fold rekey (S6b.1).
 */
const OTHER_SHELF_DIR = join(iRoot, 'shelves', 'otra')

const PLAIN_BLUEPRINT_NAME = 'plain_V_0-1-0'
const PLAIN_BLUEPRINT_REL = 'specs/bluepriNNts/plain_V_0-1-0_NN.md'

const PLAIN_BLUEPRINT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 2',
  'title: "Plain"',
  'parent_spec:',
  '  name: "iNNfo_V_0-7-0"',
  '  url: "specs/iNNfo_V_0-7-0_NN.md"',
  '---',
  '',
  '# NN Concept Definition',
  '',
  '## NN Concept Definition: Note',
  'type:: list',
  '',
  '## NN Concept Definition: Tag',
  'type:: list',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: body',
  'concept:: Note',
  'type:: string',
  '',
].join('\n')

const PLAIN_MODEL = [
  '---',
  'level: 3',
  'title: "Notes"',
  'knowledge_version: "V_0-1-0"',
  'parent_spec:',
  '  name: "plain_V_0-1-0"',
  '  url: "specs/bluepriNNts/plain_V_0-1-0_NN.md"',
  '---',
  '',
  '# NN Note',
  '',
  '## NN Note: One',
  'slug:: one',
  'body:: first',
  '',
].join('\n')

/** A Book instance that references another model through a typed field on its root. */
function referringBookModel(slug: string, title: string, related: string): string {
  return bookModel(slug, title, { name: '00 Opening', slug: '00-opening', voice: 'warm' }).replace(
    `## NN Book: ${title}\nslug:: ${slug}\n`,
    `## NN Book: ${title}\nslug:: ${slug}\nrelated:: ${related}\n`,
  )
}

const MOVE_INTRO_TO_WELCOME: ChangeItem = {
  id: 'c-01',
  op: 'move_model',
  target: 'fiction/intro',
  to: 'fiction/welcome',
}

describe('move_model of an instance (distributed-storage S6b)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(iRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(iRoot)
    for (const dir of [iChangesDir, iBlueprintsDir, iKnowledgeDir, iShelfDir, OTHER_SHELF_DIR]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(iSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(iSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'plain_V_0-1-0_NN.md'), PLAIN_BLUEPRINT, 'utf-8')
    await writeFile(
      join(iShelfDir, 'fiction_TestLab_NN.md'),
      shelfModel('fiction', 'Fiction'),
      'utf-8',
    )
    await writeFile(
      join(OTHER_SHELF_DIR, 'otra_TestLab_NN.md'),
      shelfModel('otra', 'Otra'),
      'utf-8',
    )
    await writeFile(join(iKnowledgeDir, 'notes_NN.md'), PLAIN_MODEL, 'utf-8')
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(iRoot)
  })

  it('rejects a compact target with MOVE_REQUIRES_INSTANCE', async () => {
    const before = await readFile(join(iKnowledgeDir, 'notes_NN.md'), 'utf-8')
    const res = await applyInstance([
      { id: 'c-01', op: 'move_model', target: 'notes', to: 'notes-two' },
    ])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MOVE_REQUIRES_INSTANCE')
    expect(await readFile(join(iKnowledgeDir, 'notes_NN.md'), 'utf-8')).toBe(before)
  })

  it('rejects an occupied id with MODEL_EXISTS and changes nothing', async () => {
    const paths = await writeThreeVideos()
    const before = await readFile(paths.introA!, 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'move_model',
        target: 'fiction/intro',
        to: 'fiction/dune',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MODEL_EXISTS')
    expect(await readFile(paths.introA!, 'utf-8')).toBe(before)
    expect(existsSync(paths.pepper!)).toBe(true)
  })

  it('rejects a missing container with CONTAINER_MISSING', async () => {
    const paths = await writeThreeVideos()
    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'move_model',
        target: 'fiction/intro',
        to: 'no-such-shelf/intro',
      },
    ])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('CONTAINER_MISSING')
    expect(existsSync(paths.introA!)).toBe(true)
  })

  it('rejects an occupied destination folder, leaving the original in place', async () => {
    const paths = await writeThreeVideos()
    await mkdir(join(iShelfDir, 'assets', 'welcome'), { recursive: true })
    await writeFile(join(iShelfDir, 'assets', 'welcome', 'stray.txt'), 'occupied', 'utf-8')

    const res = await applyInstance([MOVE_INTRO_TO_WELCOME])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MOVE_DESTINATION_OCCUPIED')
    expect(existsSync(paths.introA!)).toBe(true)
    expect(existsSync(join(iShelfDir, 'assets', 'welcome', 'stray.txt'))).toBe(true)
  })

  it('renames folder, stem and id together and the old id stops resolving', async () => {
    const paths = await writeThreeVideos()

    const res = await applyInstance([MOVE_INTRO_TO_WELCOME])

    expect(res.success).toBe(true)
    const newRel = 'shelves/fiction/assets/welcome/welcome_TestLab_NN.md'
    expect(existsSync(join(iRoot, newRel))).toBe(true)
    expect(existsSync(paths.introA!)).toBe(false)
    expect(existsSync(join(iShelfDir, 'assets', 'intro'))).toBe(false)

    const moved = parseKnowledge(await readFile(join(iRoot, newRel), 'utf-8'))
    expect(moved.elements.get('Book')![0]!.slug).toBe('welcome')
    // The body changed (the root slug), so the moved model is bumped.
    expect(res.models!['fiction/welcome']).toEqual({
      base_version: 'V_0-1-0',
      result_version: 'V_0-1-1',
    })
    const oldId = await validateKnowledge(iRoot, 'fiction/intro', undefined, undefined, false, {
      checkFreshness: false,
    })
    expect(oldId.valid).toBe(false)
    expect(oldId.errors[0]!.message).toContain('Model not found')
    const newId = await validateKnowledge(iRoot, 'fiction/welcome', undefined, undefined, false, {
      checkFreshness: false,
    })
    expect(newId.valid).toBe(true)
  })

  it('relocates between containers with no version transition when the body does not change', async () => {
    const paths = await writeThreeVideos()
    const before = await readFile(paths.introB!, 'utf-8')

    const res = await applyInstance([
      { id: 'c-01', op: 'move_model', target: 'poetry/intro', to: 'otra/intro' },
    ])

    expect(res.success).toBe(true)
    const movedRel = 'shelves/otra/assets/intro/intro_TestLab_NN.md'
    expect(existsSync(join(iRoot, movedRel))).toBe(true)
    expect(existsSync(paths.introB!)).toBe(false)
    expect(await readFile(join(iRoot, movedRel), 'utf-8')).toBe(before)
    // Same slug, same body: the model is relocated, not bumped.
    expect(res.models!['otra/intro']).toBeUndefined()
    expect(existsSync(join(iRoot, 'shelves', 'poetry', 'assets', 'intro'))).toBe(false)
  })

  it('rejects an invalid result with VALIDATION_FAILED, changing no file or folder', async () => {
    const paths = await writeThreeVideos()
    // The moved model already carries an undeclared concept, so the result is invalid.
    await writeFile(
      paths.introA!,
      `${await readFile(paths.introA!, 'utf-8')}\n# NN Unicorn\n\n## NN Unicorn: Sparkle\n\n`,
      'utf-8',
    )
    const before = await readFile(paths.introA!, 'utf-8')

    const res = await applyInstance([MOVE_INTRO_TO_WELCOME])

    expect(res.success).toBe(false)
    expect(res.status).toBe('rejected')
    expect(res.errors!.map((e) => e.code)).toContain('VALIDATION_FAILED')
    expect(await readFile(paths.introA!, 'utf-8')).toBe(before)
    expect(existsSync(join(iShelfDir, 'assets', 'welcome'))).toBe(false)
  })

  it('is not a title change: renaming the root element moves nothing', async () => {
    const paths = await writeThreeVideos()

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'rename_element',
        target: 'fiction/intro@intro',
        from: 'Intro',
        name: 'Welcome',
      },
    ])

    expect(res.success).toBe(true)
    expect(existsSync(paths.introA!)).toBe(true)
    expect(existsSync(join(iShelfDir, 'assets', 'welcome'))).toBe(false)
    expect(await readFile(paths.introA!, 'utf-8')).toContain('## NN Book: Welcome')
  })

  it('rename_element leaves assets/<slug> untouched', async () => {
    const paths = await writeThreeVideos()
    // The legacy path renamed `<model dir>/assets/<slug>`; slugs are immutable now,
    // so the folder must survive the rename (design A10, F12).
    const assetDir = join(iShelfDir, 'assets', 'intro', 'assets', '00-opening')
    await mkdir(assetDir, { recursive: true })
    await writeFile(join(assetDir, 'still.txt'), 'asset', 'utf-8')

    const res = await applyInstance([
      {
        id: 'c-01',
        op: 'rename_element',
        target: 'fiction/intro@00-opening',
        from: '00 Opening',
        name: 'Hook',
      },
    ])

    expect(res.success).toBe(true)
    expect(existsSync(join(assetDir, 'still.txt'))).toBe(true)
    expect(await readFile(paths.introA!, 'utf-8')).toContain('## NN Chapter: Hook')
  })

  it('reports MOVE_LEAVES_DANGLING_REFERENCES when the referrer is not retargeted', async () => {
    await writeThreeVideos()
    const referrerPath = await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )
    const before = await readFile(referrerPath, 'utf-8')

    const res = await applyInstance([MOVE_INTRO_TO_WELCOME])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MOVE_LEAVES_DANGLING_REFERENCES')
    expect(await readFile(referrerPath, 'utf-8')).toBe(before)
    expect(existsSync(join(iShelfDir, 'assets', 'intro'))).toBe(true)
  })

  it('applies when the same changeset retargets every referrer', async () => {
    const paths = await writeThreeVideos()
    const referrerPath = await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )

    const res = await applyInstance([
      MOVE_INTRO_TO_WELCOME,
      {
        id: 'c-02',
        op: 'update_field',
        target: 'fiction/dune@dune&related',
        from: 'fiction/intro',
        to: 'fiction/welcome',
      },
    ])

    expect(res.success).toBe(true)
    const referrer = await readFile(referrerPath, 'utf-8')
    expect(referrer).toContain('related:: fiction/welcome')
    expect(referrer).not.toContain('related:: fiction/intro')
    expect(existsSync(paths.introA!)).toBe(false)

    const workspace = await validateKnowledge(
      iRoot,
      'fiction/welcome',
      undefined,
      undefined,
      true,
      { checkFreshness: false },
    )
    expect(workspace.errors.filter((e) => /REF_MODEL_NOT_FOUND|Dangling/.test(e.message))).toEqual(
      [],
    )
  })

  it('propose_changeset returns the missing update_field changes as missing_referrer_updates', async () => {
    await writeThreeVideos()
    await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )

    const proposed = await proposeChangeset(
      iRoot,
      { operations: [MOVE_INTRO_TO_WELCOME], open: false },
      { writer },
    )

    expect(proposed.success).toBe(false)
    const error = proposed.errors!.find((e) => e.code === 'MOVE_LEAVES_DANGLING_REFERENCES')
    expect(error).toBeDefined()
    const missing =
      (error as { missing_referrer_updates?: ChangeItem[] }).missing_referrer_updates ?? []
    expect(missing).toHaveLength(1)
    expect(missing[0]!.op).toBe('update_field')
    expect(missing[0]!.target).toBe('fiction/dune@dune&related')
    expect(missing[0]!.to).toBe('fiction/welcome')
  })
})

/* ── remove_model: a recorded removal of an instance model ───────────────────
 *
 * A sealed, reviewable change, not a filesystem delete. The apply guards run
 * before any write; the file disappears inside the same atomic persistence.
 */

const REMOVE_INTRO: ChangeItem = {
  id: 'c-01',
  op: 'remove_model',
  target: 'fiction/intro',
}

describe('remove_model of an instance (recorded model removal)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(iRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(iRoot)
    for (const dir of [iChangesDir, iBlueprintsDir, iKnowledgeDir, iShelfDir, OTHER_SHELF_DIR]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(iSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(iSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), BOOK_BLUEPRINT, 'utf-8')
    await writeFile(join(iBlueprintsDir, 'plain_V_0-1-0_NN.md'), PLAIN_BLUEPRINT, 'utf-8')
    await writeFile(
      join(iShelfDir, 'fiction_TestLab_NN.md'),
      shelfModel('fiction', 'Fiction'),
      'utf-8',
    )
    await writeFile(
      join(OTHER_SHELF_DIR, 'otra_TestLab_NN.md'),
      shelfModel('otra', 'Otra'),
      'utf-8',
    )
    await writeFile(join(iKnowledgeDir, 'notes_NN.md'), PLAIN_MODEL, 'utf-8')
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(iRoot)
  })

  it('deletes the file inside the apply and records the removal, with no version transition', async () => {
    const paths = await writeThreeVideos()

    const res = await applyInstance([REMOVE_INTRO])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(res.status).toBe('applied')
    expect(res.removedModels).toEqual(['fiction/intro'])
    expect(existsSync(paths.introA!)).toBe(false)
    // The instance root folder goes with the file; the sibling model stays.
    expect(existsSync(join(iShelfDir, 'assets', 'intro'))).toBe(false)
    expect(existsSync(paths.pepper!)).toBe(true)
    // A removed model has no next version.
    expect(res.models!['fiction/intro']).toBeUndefined()
    expect(Object.keys(res.models!)).toEqual([])
  })

  it('keeps a folder that still holds other files and names them in a warning (UP-19)', async () => {
    const paths = await writeThreeVideos()
    const folder = join(iShelfDir, 'assets', 'intro')
    await writeFile(join(folder, 'render.mp4'), 'bytes', 'utf-8')

    const res = await applyInstance([REMOVE_INTRO])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(existsSync(paths.introA!)).toBe(false)
    // A file that is not the model is never deleted by remove_model...
    expect(existsSync(join(folder, 'render.mp4'))).toBe(true)
    // ...but the leftover is reported, so the folder is not silently left behind.
    const warning = (res.warnings ?? []).find((w) => w.message.includes('render.mp4'))
    expect(warning, JSON.stringify(res.warnings)).toBeDefined()
    expect(warning!.path).toBe('fiction/intro')
  })

  it('records the removal in the changeset: applied, sealed, with its evidence', async () => {
    await writeThreeVideos()
    const cs = await writeInstanceCs([REMOVE_INTRO])

    const res = await applyChange(iRoot, cs)
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const text = await readFile(join(iRoot, cs), 'utf-8')
    const doc = parseChangeset(text)
    expect(doc.frontmatter.status).toBe('applied')
    expect(verifyProposalSha(doc)).toBe(true)
    expect(text).toContain('op:: remove_model')
    expect(text).toContain('target:: fiction/intro')
    // An applied change carries no per-change resolution: the batch-wide facts are
    // written once, in the frontmatter (change-provenance).
    expect(doc.changes[0]!.status).toBeUndefined()
    expect(doc.changes[0]!.resolution).toBeUndefined()
  })

  it('leaves check_domain with no MODEL_WITHOUT_FILE for the removed id', async () => {
    await writeThreeVideos()

    const before = await checkWorkspace(iRoot, { offline: true })
    expect(before.provenance.diagnostics.map((d) => d.code)).not.toContain('MODEL_WITHOUT_FILE')

    const res = await applyInstance([REMOVE_INTRO])
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const after = await checkWorkspace(iRoot, { offline: true })
    expect(after.provenance.diagnostics.map((d) => d.code)).not.toContain('MODEL_WITHOUT_FILE')
  })

  it('rejects a compact model with REMOVE_REQUIRES_INSTANCE and deletes nothing', async () => {
    const before = await readFile(join(iKnowledgeDir, 'notes_NN.md'), 'utf-8')

    const res = await applyInstance([{ id: 'c-01', op: 'remove_model', target: 'notes' }])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('REMOVE_REQUIRES_INSTANCE')
    expect(await readFile(join(iKnowledgeDir, 'notes_NN.md'), 'utf-8')).toBe(before)
  })

  it('rejects a missing model with MODEL_NOT_FOUND', async () => {
    const res = await applyInstance([{ id: 'c-01', op: 'remove_model', target: 'fiction/ghost' }])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('MODEL_NOT_FOUND')
  })

  it('rejects a model whose folder still holds another model, naming the ids', async () => {
    const paths = await writeThreeVideos()

    const res = await applyInstance([{ id: 'c-01', op: 'remove_model', target: 'fiction' }])

    expect(res.success).toBe(false)
    const error = res.errors!.find((e) => e.code === 'REMOVE_MODEL_HAS_DESCENDANTS')
    expect(error, JSON.stringify(res.errors)).toBeDefined()
    expect(error!.message).toContain('fiction/intro')
    expect(existsSync(paths.introA!)).toBe(true)
  })

  it('rejects a model a live reference addresses, leaving the file in place', async () => {
    const paths = await writeThreeVideos()
    const referrerPath = await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )
    const before = await readFile(referrerPath, 'utf-8')

    const res = await applyInstance([REMOVE_INTRO])

    expect(res.success).toBe(false)
    expect(res.errors!.map((e) => e.code)).toContain('REMOVE_LEAVES_DANGLING_REFERENCES')
    expect(existsSync(paths.introA!)).toBe(true)
    expect(await readFile(referrerPath, 'utf-8')).toBe(before)
  })

  it('applies when the same changeset retargets every referrer away from the id', async () => {
    const paths = await writeThreeVideos()
    const referrerPath = await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )

    const res = await applyInstance([
      REMOVE_INTRO,
      {
        id: 'c-02',
        op: 'update_field',
        target: 'fiction/dune@dune&related',
        from: 'fiction/intro',
        to: 'fiction/dune',
      },
    ])

    expect(res.success, JSON.stringify(res.errors)).toBe(true)
    expect(existsSync(paths.introA!)).toBe(false)
    expect(await readFile(referrerPath, 'utf-8')).toContain('related:: fiction/dune')

    const workspace = await validateKnowledge(iRoot, 'fiction/dune', undefined, undefined, true, {
      checkFreshness: false,
    })
    expect(workspace.errors.filter((e) => /REF_MODEL_NOT_FOUND/.test(e.message))).toEqual([])
  })

  it('answers an address to the removed id with REF_MODEL_NOT_FOUND', async () => {
    await writeThreeVideos()
    const res = await applyInstance([REMOVE_INTRO])
    expect(res.success, JSON.stringify(res.errors)).toBe(true)

    const workspace = await validateKnowledge(iRoot, undefined, undefined, undefined, true, {
      checkFreshness: false,
    })
    const dangling = workspace.errors.filter((e) => /REF_MODEL_NOT_FOUND/.test(e.message))
    expect(dangling).toEqual([])
  })

  it('propose_changeset reports the missing referrer updates before writing anything', async () => {
    await writeThreeVideos()
    await writeInstanceFile(
      PEPPER_REL,
      referringBookModel('dune', 'Pepper Mapache', 'fiction/intro'),
    )

    const proposed = await proposeChangeset(
      iRoot,
      { operations: [REMOVE_INTRO], open: false },
      { writer },
    )

    expect(proposed.success).toBe(false)
    const error = proposed.errors!.find((e) => e.code === 'REMOVE_LEAVES_DANGLING_REFERENCES')
    expect(error, JSON.stringify(proposed.errors)).toBeDefined()
    const missing =
      (error as { missing_referrer_updates?: ChangeItem[] }).missing_referrer_updates ?? []
    expect(missing).toHaveLength(1)
    expect(missing[0]!.target).toBe('fiction/dune@dune&related')
    expect(missing[0]!.op).toBe('update_field')
  })
})

/* ── extract_instance: compact elements become instance models (S6d) ──────── */

const xRoot = join(import.meta.dirname!, '..', '..', 'temp-test-facts-extract')
const xChangesDir = join(xRoot, 'changes')
const xSpecsDir = join(xRoot, 'specs')
const xBlueprintsDir = join(xSpecsDir, 'bluepriNNts')
const xKnowledgeDir = join(xRoot, 'kNNowledge')
const xShelfDir = join(xRoot, 'shelves', 'poetry')
const xShelfModelRel = 'shelves/poetry/poetry_TestLab_NN.md'

const REGISTRY_REL = 'kNNowledge/PoetryBooks_NN.md'
const INTRO_X_REL = 'shelves/poetry/assets/intro/intro_TestLab_NN.md'
const NUEVO_X_REL = 'shelves/poetry/assets/nuevo/nuevo_TestLab_NN.md'

/** The S6a blueprint plus one `Book` field and the Book -> Chapter -> Passage taxonomy. */
const EXTRACT_BLUEPRINT = BOOK_BLUEPRINT.replace(
  '# NN Concept Definition',
  [
    '# NN index',
    '',
    '* [[Book]]',
    '  * [[Chapter]]',
    '    * [[Passage]]',
    '* [[Shelf]]',
    '',
    '# NN Concept Definition',
  ].join('\n'),
)
  .replace(
    '# NN Field Definition',
    [
      '## NN Field Definition: status',
      'concept:: Book',
      'type:: select',
      'options:: [draft, published]',
      '',
      '# NN Field Definition',
    ].join('\n'),
  )
  .replace(
    '## NN Concept Definition: Chapter\ntype:: list\n',
    '## NN Concept Definition: Chapter\ntype:: list\n\n## NN Concept Definition: Passage\ntype:: list\n',
  )

/** A compact registry: two `Book` elements, one carrying a nested `Chapter`. */
const REGISTRY_MODEL = [
  '---',
  'level: 3',
  'title: "Poetry Books"',
  'knowledge_version: "V_0-1-0"',
  'parent_spec:',
  `  name: "${BOOK_BLUEPRINT_NAME}"`,
  `  url: "${BOOK_BLUEPRINT_REL}"`,
  '---',
  '',
  '# NN Book',
  '',
  '## NN Book: Intro',
  'slug:: intro',
  'status:: published',
  '### NN Chapter: 00 Opening',
  'slug:: 00-opening',
  'voice:: warm',
  'mood:: calm',
  '#### NN Passage: Presenter',
  'slug:: presenter',
  '',
  '## NN Book: Nuevo',
  'slug:: nuevo',
  'status:: draft',
  '',
].join('\n')

const EXTRACT_INTRO: ChangeItem = {
  id: 'c-01',
  op: 'extract_instance',
  target: 'PoetryBooks@intro',
  to: 'poetry/intro',
  blueprint_name: BOOK_BLUEPRINT_NAME,
  blueprint_url: BOOK_BLUEPRINT_REL,
}

const EXTRACT_NUEVO: ChangeItem = {
  id: 'c-02',
  op: 'extract_instance',
  target: 'PoetryBooks@nuevo',
  to: 'poetry/nuevo',
  blueprint_name: BOOK_BLUEPRINT_NAME,
  blueprint_url: BOOK_BLUEPRINT_REL,
}

async function applyExtract(changes: ChangeItem[], name = 'extract_changes_NN.md') {
  const withEvidence = changes.map((c) =>
    c.evidence === undefined ? { ...c, evidence: 'decision' } : c,
  )
  const doc = {
    frontmatter: {
      spec_version: 'V_0-4-0',
      level: 3 as const,
      parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-6-0',
      status: 'proposed' as const,
      proposal_sha: computeProposalSha(withEvidence),
    },
    changes: withEvidence,
  }
  await writeFile(join(xChangesDir, name), serializeChangeset(doc), 'utf-8')
  return applyChange(xRoot, 'changes/' + name)
}

describe('extract_instance of a compact element (distributed-storage S6d)', () => {
  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(xRoot, '.cache')
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
    await rmWithRetry(xRoot)
    for (const dir of [xChangesDir, xBlueprintsDir, xKnowledgeDir, xShelfDir]) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(join(xSpecsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeFile(join(xSpecsDir, 'iNNfo_V_0-7-0_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(xBlueprintsDir, 'TestLab_V_0-1-0_NN.md'), EXTRACT_BLUEPRINT, 'utf-8')
    await writeFile(join(xRoot, xShelfModelRel), shelfModel('poetry', 'Poetry'), 'utf-8')
    await writeFile(join(xRoot, REGISTRY_REL), REGISTRY_MODEL, 'utf-8')
  })

  afterEach(async () => {
    delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(xRoot)
  })

  it('creates one instance model per extracted element and empties the source', async () => {
    const res = await applyExtract([EXTRACT_INTRO, EXTRACT_NUEVO])

    expect(res.errors).toBeUndefined()
    expect(res.success).toBe(true)
    expect(res.status).toBe('applied')
    expect(existsSync(join(xRoot, INTRO_X_REL))).toBe(true)
    expect(existsSync(join(xRoot, NUEVO_X_REL))).toBe(true)

    const intro = parseKnowledge(await readFile(join(xRoot, INTRO_X_REL), 'utf-8'))
    const books = intro.elements.get('Book') ?? []
    expect(books).toHaveLength(1)
    expect(books[0]!.slug).toBe('intro')
    expect(books[0]!.fields.status).toBe('published')
    // The descendant Chapter came with it, slug and values unchanged.
    const chapters = intro.elements.get('Chapter') ?? []
    expect(chapters.map((s) => s.slug)).toEqual(['00-opening'])
    expect(chapters[0]!.fields.voice).toBe('warm')
    expect(chapters[0]!.fields.mood).toBe('calm')
    expect(chapters[0]!.parentSlug).toBe('intro')
    // The grandchild Passage travelled too, still under its Chapter.
    const passages = intro.elements.get('Passage') ?? []
    expect(passages.map((l) => l.slug)).toEqual(['presenter'])
    expect(passages[0]!.parentSlug).toBe('00-opening')

    // The source no longer holds either Book: no double storage remains.
    const source = parseKnowledge(await readFile(join(xRoot, REGISTRY_REL), 'utf-8'))
    expect(source.elements.get('Book') ?? []).toEqual([])

    const ws = await validateKnowledge(xRoot, 'poetry/intro', undefined, undefined, true, {
      checkFreshness: false,
    })
    expect(
      ws.errors.filter((e) =>
        /DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL|PLACEMENT_MISMATCH/.test(e.message),
      ),
    ).toEqual([])
  })

  it('records only a result version for each instance and one bump for the source', async () => {
    const before = parseKnowledge(await readFile(join(xRoot, REGISTRY_REL), 'utf-8'))
    const res = await applyExtract([EXTRACT_INTRO, EXTRACT_NUEVO])

    expect(res.success).toBe(true)
    const introModels = res.models!['poetry/intro']!
    expect(introModels).not.toHaveProperty('base_version')
    expect(introModels.result_version).toBeTruthy()
    const sourceTransition = res.models!['PoetryBooks']!
    expect(sourceTransition.base_version).toBe(String(before.frontmatter.knowledge_version))
    expect(sourceTransition.result_version).not.toBe(sourceTransition.base_version)

    const applied = parseResolved(
      await readFile(join(xRoot, 'changes', 'extract_changes_NN.md'), 'utf-8'),
    )
    // The extracted slug set is an execution fact: the fold re-keys units through it.
    expect(applied.changes[0]!.extracted_slugs).toEqual(['intro', '00-opening', 'presenter'])
    expect(applied.changes[1]!.extracted_slugs).toEqual(['nuevo'])
    // A recorded target keeps pointing at where the change was applied.
    expect(applied.changes[0]!.resolved_target).toBe('PoetryBooks@intro')
  })

  it('never alters the field values of the extracted element', async () => {
    const res = await applyExtract([EXTRACT_INTRO])
    expect(res.success).toBe(true)
    const nuevo = parseKnowledge(await readFile(join(xRoot, INTRO_X_REL), 'utf-8'))
    const el = nuevo.elements.get('Book')![0]!
    expect(el.fields).toMatchObject({ status: 'published' })
    expect(el.name).toBe('Intro')
  })

  it('rejects an element of a concept the blueprint does not distribute', async () => {
    // `Chapter` is compact in the pinned blueprint: only a distributed concept may
    // become its own model.
    const res = await applyExtract([
      { ...EXTRACT_INTRO, target: 'PoetryBooks@00-opening', to: 'poetry/opening' },
    ])

    expect(res.success).toBe(false)
    expect(res.errors![0]!.code).toBe('EXTRACT_NOT_DISTRIBUTED')
    expect(res.errors![0]!.message).toContain('Chapter')
    expect(existsSync(join(xRoot, INTRO_X_REL))).toBe(false)
  })

  it('rejects a destination whose slug is not the element slug', async () => {
    const res = await applyExtract([{ ...EXTRACT_INTRO, to: 'poetry/welcome' }])

    expect(res.success).toBe(false)
    expect(res.errors![0]!.code).toBe('EXTRACT_SLUG_MISMATCH')
    expect(res.errors![0]!.message).toContain('intro')
  })

  it('an existing instance is MODEL_EXISTS and points at remove_element', async () => {
    await mkdir(join(xRoot, INTRO_X_REL, '..'), { recursive: true })
    await writeFile(
      join(xRoot, INTRO_X_REL),
      bookModel('intro', 'Intro', { name: '00 Opening', slug: '00-opening', voice: 'warm' }),
      'utf-8',
    )

    const res = await applyExtract([EXTRACT_INTRO])

    expect(res.success).toBe(false)
    const error = res.errors!.find((e) => e.code === 'MODEL_EXISTS')!
    expect(error).toBeDefined()
    expect(error.message).toContain('remove_element')
    // The source keeps its element: nothing was cut.
    const source = parseKnowledge(await readFile(join(xRoot, REGISTRY_REL), 'utf-8'))
    expect((source.elements.get('Book') ?? []).map((v) => v.slug)).toEqual(['intro', 'nuevo'])
  })

  it('rejects an instance model as the source', async () => {
    const res = await applyExtract([
      { ...EXTRACT_INTRO, target: 'poetry@poetry', to: 'poetry/otra' },
    ])

    expect(res.success).toBe(false)
    expect(res.errors![0]!.code).toBe('EXTRACT_REQUIRES_COMPACT')
  })

  it('one occupied destination rejects the whole extraction group (A-14)', async () => {
    // Something already claims the folder `nuevo` would land in. Nothing may be
    // written for either element: the migration is all or nothing.
    await mkdir(join(xShelfDir, 'assets', 'nuevo'), { recursive: true })

    const res = await applyExtract([EXTRACT_INTRO, EXTRACT_NUEVO])

    expect(res.success).toBe(false)
    expect(res.status).toBe('conflict')
    const occupied = res.errors!.find((e) => e.code === 'EXTRACT_DESTINATION_OCCUPIED')!
    expect(occupied).toBeDefined()
    expect(occupied.message).toContain('poetry/nuevo')
    // The sibling extraction of the same source is reported as depending on it.
    const dependent = res.errors!.find((e) => e.code === 'DEPENDS_ON_CONFLICTED_CHANGE')!
    expect(dependent).toBeDefined()
    expect(dependent.message).toContain('c-01')

    expect(existsSync(join(xRoot, INTRO_X_REL))).toBe(false)
    expect(existsSync(join(xRoot, NUEVO_X_REL))).toBe(false)
    // Both elements are still in the registry: the cut never ran.
    const source = parseKnowledge(await readFile(join(xRoot, REGISTRY_REL), 'utf-8'))
    expect((source.elements.get('Book') ?? []).map((v) => v.slug)).toEqual(['intro', 'nuevo'])
    expect((source.elements.get('Chapter') ?? []).map((s) => s.slug)).toEqual(['00-opening'])
  })
})
