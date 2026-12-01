import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { buildNodeDomainIndex } from './domain-index.js'
import { findKnowledgeFile } from './spec.js'
import { readKnowledge } from './list-read.js'

const BLUEPRINT = [
  '---',
  'level: 2',
  'title: "Book Script"',
  'blueprint_name: "TestLab"',
  'blueprint_version: "V_0-1-0"',
  '---',
  '',
  '# NN Concept Definition',
  '',
  '## NN Concept Definition: Shelf',
  'slug:: shelf',
  'type:: list',
  'storage:: distributed',
  'placement:: "shelves/{slug}/"',
  '',
  '## NN Concept Definition: Book',
  'slug:: book',
  'type:: list',
  'storage:: distributed',
  'container:: Shelf',
  'placement:: "{container}/assets/{slug}/"',
  '',
].join('\n')

function model(
  blueprintUrl: string,
  concept: string,
  name: string,
  bp = 'TestLab_V_0-1-0',
): string {
  return [
    '---',
    'level: 3',
    'parent_spec:',
    `  name: ${bp}`,
    `  url: ${blueprintUrl}`,
    '---',
    '',
    `# NN ${concept}`,
    '',
    `## NN ${concept}: ${name}`,
    `slug:: ${name}`,
    '',
  ].join('\n')
}

describe('buildNodeDomainIndex', () => {
  let root: string
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-domain-index-'))
    await mkdir(join(root, 'bp'), { recursive: true })
    await writeFile(join(root, 'bp', 'testlab_NN.md'), BLUEPRINT, 'utf-8')
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  async function put(rel: string, content: string) {
    await mkdir(join(root, rel, '..'), { recursive: true })
    await writeFile(join(root, rel), content, 'utf-8')
  }

  it('builds hierarchical ids for two shelf that each hold a Book named intro', async () => {
    const url = 'bp/testlab_NN.md'
    await put('shelves/villa/villa_TestLab_NN.md', model(url, 'Shelf', 'villa'))
    await put(
      'shelves/poetry/poetry_TestLab_NN.md',
      model(url, 'Shelf', 'poetry'),
    )
    await put('shelves/villa/assets/intro/intro_TestLab_NN.md', model(url, 'Book', 'intro'))
    await put('shelves/poetry/assets/intro/intro_TestLab_NN.md', model(url, 'Book', 'intro'))

    const { index, pathOf } = await buildNodeDomainIndex(root)
    expect(index.models.map((m) => m.id)).toEqual([
      'poetry',
      'poetry/intro',
      'villa',
      'villa/intro',
    ])
    expect(pathOf('villa/intro')).toBe(
      join(root, 'shelves', 'villa', 'assets', 'intro', 'intro_TestLab_NN.md'),
    )
    expect(pathOf('intro')).toBeNull()
  })

  it('an unresolvable bluepriNNt yields MODEL_UNADDRESSABLE in strict mode and the model gets no id', async () => {
    await put(
      'x/orphan_ghost_NN.md',
      model('https://example.invalid/ghost_NN.md', 'Thing', 'orphan', 'ghost_V_0-1-0'),
    )
    const { index } = await buildNodeDomainIndex(root, { strict: true })
    expect(index.models).toEqual([])
    const d = index.diagnostics.find((x) => x.code === 'MODEL_UNADDRESSABLE')
    expect(d?.message).toContain('ghost_V_0-1-0')
  })

  it('by default an unresolvable bluepriNNt declares no storage, so the model is compact and still listed', async () => {
    await put(
      'x/orphan_ghost_NN.md',
      model('https://example.invalid/ghost_NN.md', 'Thing', 'orphan', 'ghost_V_0-1-0'),
    )
    const { index } = await buildNodeDomainIndex(root)
    expect(index.models.map((m) => m.id)).toEqual(['orphan_ghost'])
  })

  it('resolves by hierarchical id only: a bare slug or stem does not resolve, a path throws, candidates are listed', async () => {
    const url = 'bp/testlab_NN.md'
    await put('shelves/villa/villa_TestLab_NN.md', model(url, 'Shelf', 'villa'))
    await put(
      'shelves/poetry/poetry_TestLab_NN.md',
      model(url, 'Shelf', 'poetry'),
    )
    await put('shelves/villa/assets/intro/intro_TestLab_NN.md', model(url, 'Book', 'intro'))
    await put('shelves/poetry/assets/intro/intro_TestLab_NN.md', model(url, 'Book', 'intro'))

    expect(await findKnowledgeFile(root, 'villa/intro')).toBe(
      join(root, 'shelves', 'villa', 'assets', 'intro', 'intro_TestLab_NN.md'),
    )
    expect(await findKnowledgeFile(root, 'intro')).toBeNull()
    expect(await findKnowledgeFile(root, 'intro_TestLab')).toBeNull()
    await expect(
      readKnowledge(root, 'shelves/villa/assets/intro/intro_TestLab_NN.md'),
    ).rejects.toMatchObject({
      code: 'MODEL_ADDRESSED_BY_PATH',
    })

    const { index } = await buildNodeDomainIndex(root)
    const res = index.resolve('intro')
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.problem.message).toContain('poetry/intro, villa/intro')
  })
})
