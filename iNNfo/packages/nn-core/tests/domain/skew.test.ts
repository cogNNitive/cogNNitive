import { describe, it, expect } from 'vitest'
import { buildDomainIndex } from '../../src/domain/index'
import { versionSkew } from '../../src/domain/skew'
import type { SkewModel } from '../../src/domain/skew'
import type { DomainModelInput } from '../../src/domain/types'
import { model, resolver, shelfModel, bookModel } from './fixtures'

const at = (n: number, name: string, extra: Record<string, unknown> = {}): DomainModelInput => ({
  path: `kNNowledge/m${String(n).padStart(2, '0')}_NN.md`,
  frontmatter: { level: 3, parent_spec: { name, ...extra } },
  elements: [],
})

const pinned = (count: number, name: string, from = 0) =>
  Array.from({ length: count }, (_, i) => at(from + i, name))

const PACKAGED_URL =
  'https://raw.githubusercontent.com/org/repo/main/iNNfo/specs/bluepriNNts/TestLab/V_0-14-1/spec_NN.md'

describe('versionSkew (version-uniformity-check; design A14, A-16)', () => {
  it('passes 24 uniform pins', () => {
    expect(versionSkew(pinned(24, 'TestLab_V_0-14-1'))).toEqual([])
  })

  it('reports exactly one error per bluepriNNt with the structured meta', () => {
    const models = [...pinned(20, 'TestLab_V_0-14-1'), ...pinned(4, 'TestLab_V_0-13-6', 20)]
    const findings = versionSkew(models)
    expect(findings).toHaveLength(1)
    const [d] = findings
    expect(d.code).toBe('BLUEPRINT_VERSION_SKEW')
    expect(d.severity).toBe('error')
    expect(d.paths).toHaveLength(24)
    expect(d.meta).toMatchObject({
      blueprint: 'TestLab',
      concepts: [],
      incomparable: [],
      versions: [
        { version: 'V_0-14-1', count: 20 },
        { version: 'V_0-13-6', count: 4, paths: models.slice(20).map((m) => m.path) },
      ],
    })
    const versions = d.meta?.versions as { paths: string[] }[]
    expect(versions[0].paths).toHaveLength(10)
  })

  it('names both versions, counts and the minority paths in the message', () => {
    const models = [...pinned(3, 'TestLab_V_0-14-1'), at(3, 'TestLab_V_0-13-6')]
    const [d] = versionSkew(models)
    expect(d.message).toBe(
      'BLUEPRINT_VERSION_SKEW: bluepriNNt "TestLab" - pinned at 2 versions across 4 models: V_0-14-1 (3: kNNowledge/m00_NN.md, kNNowledge/m01_NN.md, kNNowledge/m02_NN.md), V_0-13-6 (1: kNNowledge/m03_NN.md); a domaiNN uses one version per bluepriNNt, run nn-update',
    )
  })

  it('truncates long path lists in the message with an ellipsis', () => {
    const [d] = versionSkew([...pinned(5, 'TestLab_V_0-14-1'), at(5, 'TestLab_V_0-13-6')])
    expect(d.message).toContain(
      'V_0-14-1 (5: kNNowledge/m00_NN.md, kNNowledge/m01_NN.md, kNNowledge/m02_NN.md...)',
    )
  })

  it('lists a bare name as unpinned and incomparable', () => {
    const [d] = versionSkew([...pinned(2, 'TestLab_V_0-14-1'), at(2, 'TestLab')])
    expect(d.meta?.versions).toEqual([
      { version: 'V_0-14-1', count: 2, paths: ['kNNowledge/m00_NN.md', 'kNNowledge/m01_NN.md'] },
      { version: 'unpinned', count: 1, paths: ['kNNowledge/m02_NN.md'] },
    ])
    expect(d.meta?.incomparable).toEqual([{ path: 'kNNowledge/m02_NN.md', reason: 'unpinned' }])
  })

  it('lists an unclassifiable parent_spec.url as incomparable, and accepts a classifiable one', () => {
    const models = [
      at(0, 'TestLab_V_0-14-1', { url: PACKAGED_URL }),
      at(1, 'TestLab_V_0-14-1', { url: PACKAGED_URL }),
      at(2, 'TestLab_V_0-14-1', { url: '../local/TestLab_spec_NN.md' }),
    ]
    const [d] = versionSkew(models)
    expect(d.meta?.incomparable).toEqual([
      { path: 'kNNowledge/m02_NN.md', reason: 'unclassifiable-url' },
    ])
    expect(versionSkew(models.slice(0, 2))).toEqual([])
  })

  it('treats different bluepriNNts as different concepts', () => {
    const models = [at(0, 'fiction_V_0-1-0'), at(1, 'poetry_V_0-1-0')]
    expect(versionSkew(models)).toEqual([])
    const same = [at(0, 'fiction_V_0-1-0'), at(1, 'fiction_V_0-2-0'), at(2, 'poetry_V_0-1-0')]
    const findings = versionSkew(same)
    expect(findings).toHaveLength(1)
    expect(findings[0].meta?.blueprint).toBe('fiction')
  })

  it('applies to compact models and groups names case-insensitively', () => {
    const findings = versionSkew([at(0, 'Tutorias_V_0-1-0'), at(1, 'tutorias_V_0-2-0')])
    expect(findings).toHaveLength(1)
    expect(findings[0].meta?.blueprint).toBe('Tutorias')
  })

  it('reports one finding per skewed bluepriNNt, not one per model', () => {
    const models = [
      ...pinned(6, 'TestLab_V_0-14-1'),
      ...pinned(6, 'TestLab_V_0-13-6', 6),
      ...pinned(2, 'tutorias_V_0-1-0', 12),
      ...pinned(2, 'tutorias_V_0-2-0', 14),
    ]
    expect(versionSkew(models).map((d) => d.meta?.blueprint)).toEqual(['TestLab', 'tutorias'])
  })

  it('says nothing about a single model', () => {
    expect(versionSkew([at(0, 'TestLab_V_0-14-1')])).toEqual([])
  })

  it('carries the concepts the skewed models hold', () => {
    const models = [
      { ...at(0, 'TestLab_V_0-14-1'), concepts: ['Book'] },
      { ...at(1, 'TestLab_V_0-13-6'), concepts: ['Book', 'Shelf'] },
    ]
    const [d] = versionSkew(models)
    expect(d.meta?.concepts).toEqual(['Book', 'Shelf'])
    expect(d.message).toContain('bluepriNNt "TestLab" (concepts: Book, Shelf) - pinned')
  })
})

/**
 * The coNNtent video lifecycle exactly as the bluepriNNt declares it (verified against
 * spec_NN.md V_0-37-0 on 2026-12-04). Only `archived` has an empty target list, so only
 * `archived` is terminal: a `delivered` episode can move back to draft or approved and be
 * re-rendered, so it stays in the skew aggregation.
 */
const VIDEO_LIFECYCLE = {
  '': ['idea'],
  idea: ['draft', 'archived'],
  draft: ['approved', 'archived'],
  approved: ['draft', 'failed_qa', 'delivered', 'archived'],
  failed_qa: ['draft', 'approved', 'archived'],
  delivered: ['draft', 'approved', 'archived'],
  produced: ['draft', 'approved', 'failed_qa', 'delivered', 'archived'],
  archived: [],
}


/** A model carrying the declared lifecycle value a discovery pass would supply. */
const withStatus = (n: number, name: string, status: string): SkewModel => ({
  path: `kNNowledge/m${String(n).padStart(2, '0')}_NN.md`,
  frontmatter: { level: 3, parent_spec: { name } },
  lifecycle: { value: status, transitions: { ...VIDEO_LIFECYCLE } },
})

const delivered = (n: number, name: string, status = 'delivered'): SkewModel =>
  withStatus(n, name, status)

const live = (n: number, name: string, status = 'draft'): SkewModel => withStatus(n, name, status)

describe('versionSkew excludes terminal models (web#38)', () => {
  const archived = (n: number, name: string): SkewModel => withStatus(n, name, 'archived')

  it('excludes an archived model on an older pin', () => {
    expect(versionSkew([live(0, 'coNNtent_V_0-32-8'), archived(1, 'coNNtent_V_0-24-0')])).toEqual([])
  })

  it('keeps a DELIVERED model in the aggregation: delivered is not terminal', () => {
    // coNNtent declares delivered -> draft, approved, archived, so a delivered episode can
    // be reopened and re-rendered. Silencing its pin would hide the pins most likely to matter.
    const findings = versionSkew([
      live(0, 'coNNtent_V_0-32-8'),
      delivered(1, 'coNNtent_V_0-24-0'),
    ])
    expect(findings).toHaveLength(1)
    expect(findings[0].paths).toEqual(['kNNowledge/m00_NN.md', 'kNNowledge/m01_NN.md'])
  })

  it('reports skew between two LIVE models, naming only the live ones', () => {
    const models = [live(0, 'coNNtent_V_0-32-8'), live(1, 'coNNtent_V_0-24-0')]
    const findings = versionSkew(models)
    expect(findings).toHaveLength(1)
    expect(findings[0].paths).toEqual(['kNNowledge/m00_NN.md', 'kNNowledge/m01_NN.md'])
    expect(findings[0].meta?.archiveOnly).toEqual([])
    expect(findings[0].message).toContain('across 2 models')
  })

  it('does not silently drop the archive from a live skew, it names it as archive-only', () => {
    const models = [
      live(0, 'coNNtent_V_0-32-8'),
      live(1, 'coNNtent_V_0-24-0'),
      archived(2, 'coNNtent_V_0-24-0'),
      archived(3, 'coNNtent_V_0-32-0'),
    ]
    const [d] = versionSkew(models)
    expect(d.paths).toEqual(['kNNowledge/m00_NN.md', 'kNNowledge/m01_NN.md'])
    expect(d.meta?.archiveOnly).toEqual(['V_0-32-0'])
    expect(d.meta?.archived).toEqual([
      { path: 'kNNowledge/m02_NN.md', version: 'V_0-24-0', status: 'archived' },
      { path: 'kNNowledge/m03_NN.md', version: 'V_0-32-0', status: 'archived' },
    ])
    expect(d.message).not.toContain('kNNowledge/m02_NN.md')
  })

  it('reports no skew when every model of a bluepriNNt is archived', () => {
    expect(
      versionSkew([archived(0, 'coNNtent_V_0-24-0'), archived(1, 'coNNtent_V_0-32-0')]),
    ).toEqual([])
  })

  it('still reports skew when every model is delivered, whatever the pins', () => {
    expect(
      versionSkew([
        delivered(0, 'coNNtent_V_0-24-0'),
        delivered(1, 'coNNtent_V_0-32-8'),
      ]),
    ).toHaveLength(1)
  })

  it('keeps every non-terminal status in the aggregation', () => {
    for (const status of ['idea', 'draft', 'approved', 'produced', 'failed_qa', 'delivered']) {
      const models = [live(0, 'coNNtent_V_0-32-8', status), live(1, 'coNNtent_V_0-24-0', status)]
      expect(versionSkew(models), `${status} is a working state`).toHaveLength(1)
    }
  })

  it('treats a model with no declared lifecycle as working, never as an archive', () => {
    expect(versionSkew([at(0, 'TestLab_V_0-14-1'), at(1, 'TestLab_V_0-13-6')])).toHaveLength(1)
  })

  it('leaves a bare-name (unpinned) archive out of the finding', () => {
    expect(versionSkew([live(0, 'coNNtent_V_0-32-8'), archived(1, 'coNNtent')])).toEqual([])
  })
})

describe('buildDomainIndex reports version skew', () => {
  it('adds one BLUEPRINT_VERSION_SKEW with the instance concepts', () => {
    const old = model('shelves/x/books/a/a_TestLab_NN.md', [['Book', 'a']], {
      name: 'TestLab_V_0-14-0',
    })
    const index = buildDomainIndex([shelfModel('x'), old, bookModel('x', 'b')], resolver)
    const skew = index.diagnostics.filter((d) => d.code === 'BLUEPRINT_VERSION_SKEW')
    expect(skew).toHaveLength(1)
    expect(skew[0].meta).toMatchObject({ blueprint: 'TestLab', concepts: ['Book', 'Shelf'] })
    expect(index.collection('Book').find((m) => m.slug === 'a')?.flags).toEqual([
      'BLUEPRINT_VERSION_SKEW',
    ])
  })

  it('stays silent for a uniform domaiNN', () => {
    const index = buildDomainIndex(
      [shelfModel('x'), bookModel('x', 'a'), bookModel('x', 'b')],
      resolver,
    )
    expect(index.diagnostics).toEqual([])
  })
})
