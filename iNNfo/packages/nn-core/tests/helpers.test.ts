import { describe, it, expect, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listKnowledge } from '../src/index'

const tempDirs: string[] = []

async function makeRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'nn-listmodels-'))
  tempDirs.push(dir)
  return dir
}

/** Minimal frontmatter satisfying `isDiscoverableModel` (level: 3 + parent_spec). */
const MODEL_FRONTMATTER = [
  '---',
  'level: 3',
  'knowledge_version: V_0-2-0',
  'parent_spec:',
  '  name: business_V_0-2-0',
  '  url: https://example.com/business_V_0-2-0_NN.md',
  '---',
  '',
].join('\n')

describe('listKnowledge (recursive scan)', () => {
  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })))
  })

  it('finds nested model files recursively and skips ignored directories', async () => {
    const root = await makeRoot()

    // Root-level model.
    await writeFile(join(root, 'Root_V_0-1-0_NN.md'), MODEL_FRONTMATTER + '# Root', 'utf-8')

    // Nested model inside a normal subdirectory tree.
    await mkdir(join(root, 'kNNowledge', 'subdir'), { recursive: true })
    await writeFile(
      join(root, 'kNNowledge', 'subdir', 'Nested_V_0-2-0_NN.md'),
      MODEL_FRONTMATTER + '# Nested',
      'utf-8',
    )

    // Directories that must be skipped entirely.
    await mkdir(join(root, 'backups'), { recursive: true })
    await writeFile(join(root, 'backups', 'Backup_V_0-0-1_NN.md'), '# Backup', 'utf-8')
    await mkdir(join(root, 'archive'), { recursive: true })
    await writeFile(join(root, 'archive', 'Old_V_0-0-1_NN.md'), '# Old', 'utf-8')
    await mkdir(join(root, 'specs'), { recursive: true })
    await writeFile(join(root, 'specs', 'Spec_NN.md'), '# Spec', 'utf-8')
    await mkdir(join(root, 'node_modules'), { recursive: true })
    await writeFile(join(root, 'node_modules', 'Dep_V_0-0-1_NN.md'), '# Dep', 'utf-8')
    await mkdir(join(root, '.git'), { recursive: true })
    await writeFile(join(root, '.git', 'Git_V_0-0-1_NN.md'), '# Git', 'utf-8')

    // index.md must keep being skipped.
    await writeFile(join(root, 'domaiNN_NN.md'), '# Index', 'utf-8')

    const models = await listKnowledge(root)
    const ids = models.map((m) => m.id)

    expect(ids).toContain('Root_V_0-1-0')
    expect(ids).toContain('Nested_V_0-2-0')
    expect(ids).not.toContain('Backup_V_0-0-1_NN')
    expect(ids).not.toContain('Old_V_0-0-1_NN')
    expect(ids).not.toContain('Spec_NN')
    expect(ids).not.toContain('Dep_V_0-0-1_NN')
    expect(ids).not.toContain('Git_V_0-0-1_NN')
    expect(ids).not.toContain('index')

    const nested = models.find((m) => m.id === 'Nested_V_0-2-0')
    expect(nested).toBeDefined()
    expect(nested!.version).toBe('V_0-2-0')
    expect(nested!.path).toBe(join(root, 'kNNowledge', 'subdir', 'Nested_V_0-2-0_NN.md'))
  })

  it('returns an empty list for a non-existent root', async () => {
    const models = await listKnowledge(join(tmpdir(), 'does-not-exist-innfo'))
    expect(models).toEqual([])
  })

  it('H6: only returns files satisfying the shared discoverable-model predicate (level:3 + parent_spec + _NN.md), honoring root', async () => {
    const root = await makeRoot()

    // Real discoverable level-3 model: must be included.
    await writeFile(
      join(root, 'Acme_V_1-0-0_business_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: business_V_0-2-0',
        '  url: https://example.com/business_V_0-2-0_NN.md',
        '---',
        '# Model',
      ].join('\n'),
      'utf-8',
    )

    // Editor/core test fixture: same frontmatter shape, but not `_NN.md` — excluded.
    await writeFile(
      join(root, 'Ghostbusters_V_0-1-1_business_F.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: business_V_0-2-0',
        '  url: https://example.com/business_V_0-2-0_NN.md',
        '---',
        '# Fixture',
      ].join('\n'),
      'utf-8',
    )

    // README: no frontmatter, not `_NN.md` — excluded.
    await writeFile(join(root, 'README.md'), '# Read me\n', 'utf-8')

    // NN-suffixed but NOT a model (level: 2 template spec) — excluded by frontmatter.
    await writeFile(
      join(root, 'business_V_0-2-0_spec_NN.md'),
      ['---', 'level: 2', 'title: Business Template', '---', '# Template'].join('\n'),
      'utf-8',
    )

    const models = await listKnowledge(root)
    const ids = models.map((m) => m.id)

    expect(ids).toEqual(['Acme_V_1-0-0_business'])
  })

  it('ids are not paths and an equal stem in two folders is never rewritten to a path', async () => {
    const root = await makeRoot()
    await mkdir(join(root, 'a'), { recursive: true })
    await mkdir(join(root, 'b'), { recursive: true })
    await writeFile(join(root, 'a', 'Same_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')
    await writeFile(join(root, 'b', 'Same_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')
    await writeFile(join(root, 'Solo_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')
    const models = await listKnowledge(root)
    // the duplicate id is reported by the index, never rewritten into a path form
    expect(models.map((m) => m.id)).toEqual(['Same_business', 'Same_business', 'Solo_business'])
    expect(models.some((m) => m.id.includes('/') || m.id.endsWith('.md'))).toBe(false)
  })

  it('an id is unchanged when a same-stem file is added elsewhere', async () => {
    const root = await makeRoot()
    await writeFile(join(root, 'Solo_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')
    const before = (await listKnowledge(root)).map((m) => m.id)
    await mkdir(join(root, 'other'), { recursive: true })
    await writeFile(join(root, 'other', 'Solo_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')
    const after = (await listKnowledge(root)).map((m) => m.id)
    expect(before).toEqual(['Solo_business'])
    expect(after[0]).toBe('Solo_business')
  })

  // Issue #52: a bluepriNNt package ships no samples (the retired Ghostbusters models were).
  // A `samples/` folder is never a source of domain kNNowledge, so a Level-3 document kept
  // there is not a model of the domaiNN that carries it, whatever folder holds it.
  it('never lists a Level-3 document under a bluepriNNt samples/ folder', async () => {
    const root = await makeRoot()
    await writeFile(join(root, 'Real_business_NN.md'), MODEL_FRONTMATTER, 'utf-8')

    // The retired shape: a sample kept beside the package it illustrates (hydrated copy).
    await mkdir(join(root, 'specs', 'bluepriNNts', 'business', 'samples'), { recursive: true })
    await writeFile(
      join(root, 'specs', 'bluepriNNts', 'business', 'samples', 'Ghostbusters_business_NN.md'),
      MODEL_FRONTMATTER,
      'utf-8',
    )
    // The worst shape: the sample copied into kNNowledge, where discovery does walk.
    await mkdir(join(root, 'kNNowledge', 'bluepriNNts', 'business', 'samples'), { recursive: true })
    await writeFile(
      join(root, 'kNNowledge', 'bluepriNNts', 'business', 'samples', 'Ghostbusters_business_NN.md'),
      MODEL_FRONTMATTER,
      'utf-8',
    )

    // A sample is excluded; the rest of a package keeps being readable: its procedures feed
    // the Procedures view through another path, not through the model index.
    await mkdir(join(root, 'specs', 'bluepriNNts', 'business', 'assets'), { recursive: true })

    const models = await listKnowledge(root)
    expect(models.map((m) => m.id)).toEqual(['Real_business'])
  })

  it('lists a misplaced file under kNNowledge and never lists a changeset', async () => {
    const root = await makeRoot()
    await mkdir(join(root, 'kNNowledge', 'deep', 'er'), { recursive: true })
    await writeFile(
      join(root, 'kNNowledge', 'deep', 'er', 'Odd_business_NN.md'),
      MODEL_FRONTMATTER,
      'utf-8',
    )
    await mkdir(join(root, 'changes'), { recursive: true })
    await writeFile(
      join(root, 'changes', 'x_changes_NN.md'),
      MODEL_FRONTMATTER.replace('business_V_0-2-0', 'changes_V_0-1-0'),
      'utf-8',
    )
    expect((await listKnowledge(root)).map((m) => m.id)).toEqual(['Odd_business'])
  })
})
