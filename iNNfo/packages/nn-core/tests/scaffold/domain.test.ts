import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  planDomainScaffold,
  DOMAIN_BLUEPRINT_URL,
  parseKnowledge,
  slugify,
  DOMAIN_CORE_BLUEPRINTS,
} from '../../src/index.js'

describe('planDomainScaffold', () => {
  const plan = planDomainScaffold({ name: 'ACME Corp' })

  it('lists the canonical folders plus changes/', () => {
    expect(plan.dirs).toEqual([
      'kNNowledge',
      'sources/import',
      'sources/sync',
      'sources/conversations',
      'conversations',
      'artifacts',
      'procedures',
      'staging',
      'changes',
    ])
  })

  it('scaffolds an empty sources catalog with no Synchronization element', () => {
    const catalog = plan.files.find((f) => f.path === 'sources/sources_NN.md')!
    const parsed = parseKnowledge(catalog.content)
    expect(parsed.frontmatter.level).toBe(3)
    expect(parsed.frontmatter.parent_spec).toMatchObject({ name: 'sources' })
    expect(parsed.elements.get('Synchronization') ?? []).toHaveLength(0)
    expect(parsed.elements.get('Source') ?? []).toHaveLength(0)
    expect(catalog.content).toContain('[[Synchronization]]')
  })

  it('writes .gitattributes with * -text', () => {
    expect(plan.files.find((f) => f.path === '.gitattributes')?.content).toBe('* -text\n')
  })

  it('writes a domaiNN_NN.md with L3 frontmatter and workspace_id defaulting to slugify(name)', () => {
    const manifest = plan.files.find((f) => f.path === 'domaiNN_NN.md')!
    const parsed = parseKnowledge(manifest.content)
    expect(parsed.frontmatter.level).toBe(3)
    expect(parsed.frontmatter.parent_spec).toEqual({ name: 'domaiNN', url: DOMAIN_BLUEPRINT_URL })
    expect(parsed.frontmatter.knowledge_version).toBe('V_0-1-0')
    expect(parsed.frontmatter.title).toBe('ACME Corp')
    expect((parsed.frontmatter as Record<string, unknown>).workspace_id).toBe(slugify('ACME Corp'))
    expect(plan.workspaceId).toBe(slugify('ACME Corp'))
    expect(manifest.content).not.toContain('> [!NOTE]')
    expect(manifest.content).toContain('# NN index')
  })

  it('carries the ancestor specs every bluepriNNt resolves up to', () => {
    const ancestors = plan.files.filter((f) => f.path.startsWith('specs/'))
    expect(ancestors.map((f) => f.path)).toEqual([
      'specs/defiNNition_V_0-1-0_NN.md',
      'specs/iNNfo_V_0-10-0_NN.md',
    ])
    for (const file of ancestors) {
      const version = /_(V_\d+-\d+-\d+)_NN\.md$/.exec(file.path)![1]
      // The file is named for the version it declares: a stale name would hide a stale spec.
      expect(file.content).toContain(`spec_version: "${version}"`)
    }
  })

  it('lists no kNNowledge or Tags entries', () => {
    const manifest = plan.files.find((f) => f.path === 'domaiNN_NN.md')!.content
    expect(manifest).not.toMatch(/NN kNNowledge/)
    expect(manifest).not.toMatch(/NN Tags/)
  })

  it('an explicit workspace_id wins and quotes in the name are escaped', () => {
    const custom = planDomainScaffold({ name: 'The "Lab"', workspaceId: 'lab-1' })
    const parsed = parseKnowledge(custom.files[0].content)
    expect((parsed.frontmatter as Record<string, unknown>).workspace_id).toBe('lab-1')
    expect(parsed.frontmatter.title).toBe('The "Lab"')
  })
})

describe('the core tier and the distributed core bluepriNNts stay in parity', () => {
  // Two different questions that happen to have the same answer today:
  //   catalog.json `tier: "core"`      -> what the registry publishes as core
  //   DOMAIN_CORE_BLUEPRINTS           -> what a new domaiNN installs
  // The test pins the parity so neither side can drift in silence. It does not merge the
  // two lists: a blueprint may be published as core without being installed, and that is a
  // deliberate change to one list plus this test, never an accident.
  const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../..')
  const catalog = JSON.parse(
    readFileSync(join(root, 'iNNfo', 'specs', 'bluepriNNts', 'catalog.json'), 'utf8'),
  ) as { blueprints: Record<string, { tier: string }> }

  const catalogCore = Object.entries(catalog.blueprints)
    .filter(([, entry]) => entry.tier === 'core')
    .map(([name]) => name)
    .sort()

  it('reads a catalog that still declares core entries', () => {
    // A guard against the parity passing because the filter matched nothing.
    expect(catalogCore.length).toBeGreaterThan(0)
  })

  it('installs exactly the bluepriNNts the catalog publishes as core', () => {
    expect([...DOMAIN_CORE_BLUEPRINTS].sort()).toEqual(catalogCore)
  })

  it('names each core bluepriNNt once, with no duplicates', () => {
    expect(new Set(DOMAIN_CORE_BLUEPRINTS).size).toBe(DOMAIN_CORE_BLUEPRINTS.length)
    expect(new Set(catalogCore).size).toBe(catalogCore.length)
  })

  it('points every installed core bluepriNNt at a published spec', () => {
    for (const name of DOMAIN_CORE_BLUEPRINTS) {
      expect(
        existsSync(join(root, 'iNNfo', 'specs', 'bluepriNNts', name, 'spec_NN.md')),
        `${name} is installed but ships no spec_NN.md`,
      ).toBe(true)
    }
  })

  it('installs runs and never executions in DOMAIN_CORE_BLUEPRINTS', () => {
    expect(DOMAIN_CORE_BLUEPRINTS).toContain('runs')
    expect(DOMAIN_CORE_BLUEPRINTS as readonly string[]).not.toContain('executions')
    expect(planDomainScaffold({ name: 'Fresh' }).dirs).not.toContain('executions')
  })

  it('installs users in DOMAIN_CORE_BLUEPRINTS', () => {
    expect(DOMAIN_CORE_BLUEPRINTS as readonly string[]).toContain('users')
  })
})
