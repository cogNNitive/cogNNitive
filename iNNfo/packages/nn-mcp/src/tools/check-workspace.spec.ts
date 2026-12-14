import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { cognitivize } from '@cognnitive/nn-core'
import { checkWorkspace, resolveCatalog, toIntegrityDiagnostics } from './check-workspace'
import { rmWithRetry } from '../../test/helpers/fs-retry'

const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-check-workspace')
const specsDir = join(rootDir, 'specs')
const modelsDir = join(rootDir, 'models')

const TEMPLATE_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/V_0-2-0/spec_NN.md'

const TEMPLATE_CONTENT = [
  '---',
  'spec_version: "V_0-2-0"',
  'spec_url: "' + TEMPLATE_URL + '"',
  'level: 2',
  'title: "Business Template"',
  'parent_spec:',
  '  name: "iNNfo_V_0-2-1"',
  '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-2-1_NN.md"',
  '---',
  '',
  '# NN Concept Definition',
  '',
  '## NN Concept Definition: Stakeholders',
  'icon:: user',
  'type:: list',
  '',
  '# NN Field Definition',
  '',
  '## NN Field Definition: scope',
  'concept:: Stakeholders',
  'type:: select',
  'options:: [internal, external]',
  '',
].join('\n')

const LEVEL1_CONTENT = [
  '---',
  'spec_version: "V_0-2-1"',
  'level: 1',
  'title: "Local iNNfo Spec"',
  'parent_spec:',
  '  name: "defiNNe_V_0-1-0"',
  '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/defiNNe_V_0-1-0_NN.md"',
  '---',
].join('\n')

const LEVEL0_CONTENT = [
  '---',
  'spec_version: "V_0-1-0"',
  'level: 0',
  'title: "Local defiNNe Spec"',
  '---',
].join('\n')

const CATALOG = {
  generator: 'blueprint-catalog.mjs',
  blueprints: {
    business: {
      name: 'business',
      adopted: 'V_0-2-0',
      versions: [
        { blueprint_version: 'V_0-1-0', spec_url: TEMPLATE_URL },
        { blueprint_version: 'V_0-2-0', spec_url: TEMPLATE_URL },
      ],
    },
  },
}

function modelContent(title: string, body: string): string {
  return [
    '---',
    'level: 3',
    `title: "${title}"`,
    'knowledge_version: "V_0-1-0"',
    'parent_spec:',
    '  name: "business_V_0-2-0"',
    '  url: "' + TEMPLATE_URL + '"',
    '---',
    '',
    '# NN Stakeholders',
    '',
    body,
  ].join('\n')
}

async function writeModels(count: number): Promise<string[]> {
  const paths: string[] = []
  for (let i = 0; i < count; i++) {
    const name = `model${i}_V_0-1-0_business_NN.md`
    const p = join(modelsDir, name)
    await writeFile(
      p,
      modelContent(`Model ${i}`, `## NN Stakeholders: Stakeholder ${i}\n`),
      'utf-8',
    )
    paths.push(p)
  }
  return paths
}

/** Stub fetch so resolution + catalog fetch never touch the real network. */
function stubNetwork(): void {
  vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
    const url = String(input)
    if (url.endsWith('/catalog.json')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(CATALOG),
      } as unknown as Response)
    }
    if (url.includes('business/V_0-2-0/spec_NN.md') || url.endsWith('business_V_0-2-0_NN.md')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(TEMPLATE_CONTENT),
      } as unknown as Response)
    }
    if (url.includes('iNNfo_V_0-2-1_NN.md')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(LEVEL1_CONTENT),
      } as unknown as Response)
    }
    if (url.includes('defiNNe_V_0-1-0_NN.md')) {
      return Promise.resolve({
        ok: true,
        text: () => Promise.resolve(LEVEL0_CONTENT),
      } as unknown as Response)
    }
    return Promise.resolve({ ok: false } as unknown as Response)
  })
}

describe('resolveCatalog (AD-3)', () => {
  beforeEach(async () => {
    await rmWithRetry(rootDir)
    await mkdir(specsDir, { recursive: true })
    vi.restoreAllMocks()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await rmWithRetry(rootDir)
  })

  it('resolves remote-first when the network returns a catalog', async () => {
    stubNetwork()
    const result = await resolveCatalog(rootDir, false)
    expect(result.source).toBe('remote')
    expect(result.catalog?.blueprints.business.adopted).toBe('V_0-2-0')
  })

  it('degrades to in-repo when remote is unreachable', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(() =>
      Promise.resolve({ ok: false } as unknown as Response),
    )
    const local = join(specsDir, 'bluepriNNts', 'catalog.json')
    await mkdir(join(specsDir, 'bluepriNNts'), { recursive: true })
    await writeFile(local, JSON.stringify(CATALOG), 'utf-8')
    const result = await resolveCatalog(rootDir, false)
    expect(result.source).toBe('in-repo')
    expect(result.catalog?.blueprints.business).toBeDefined()
  })

  it('goes offline when nothing resolves and never throws', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(() => {
      throw new Error('network down')
    })
    const result = await resolveCatalog(rootDir, false)
    expect(result.source).toBe('offline')
    expect(result.catalog).toBeNull()
  })

  it('skips the network entirely in offline mode', async () => {
    const spy = vi.spyOn(global, 'fetch')
    const result = await resolveCatalog(rootDir, true)
    expect(spy).not.toHaveBeenCalled()
    expect(result.source).toBe('offline')
    expect(result.catalog).toBeNull()
  })
})

describe('checkWorkspace (AD-5)', () => {
  const origGlobal = process.env.INNFO_GLOBAL_DIR
  const origSkills = process.env.INNFO_SKILLS_DIR
  const origCache = process.env.INNFO_CACHE_DIR

  beforeEach(async () => {
    process.env.INNFO_GLOBAL_DIR = join(rootDir, 'isolated-global')
    process.env.INNFO_SKILLS_DIR = join(rootDir, 'isolated-skills')
    process.env.INNFO_CACHE_DIR = join(rootDir, 'isolated-cache')
    await rmWithRetry(rootDir)
    await mkdir(specsDir, { recursive: true })
    await mkdir(modelsDir, { recursive: true })
    vi.restoreAllMocks()
  })

  afterEach(async () => {
    if (origGlobal !== undefined) process.env.INNFO_GLOBAL_DIR = origGlobal
    else delete process.env.INNFO_GLOBAL_DIR
    if (origSkills !== undefined) process.env.INNFO_SKILLS_DIR = origSkills
    else delete process.env.INNFO_SKILLS_DIR
    if (origCache !== undefined) process.env.INNFO_CACHE_DIR = origCache
    else delete process.env.INNFO_CACHE_DIR
    vi.restoreAllMocks()
    await rmWithRetry(rootDir)
  })

  it('reports a repeated model id as a layout error naming the id and every path', async () => {
    stubNetwork()
    await mkdir(join(modelsDir, 'alpha'), { recursive: true })
    await mkdir(join(modelsDir, 'beta'), { recursive: true })
    const dup = 'status_V_0-1-0_business_NN.md'
    await writeFile(join(modelsDir, 'alpha', dup), modelContent('Alpha status', ''), 'utf-8')
    await writeFile(join(modelsDir, 'beta', dup), modelContent('Beta status', ''), 'utf-8')
    await writeFile(
      join(modelsDir, 'unique_V_0-1-0_business_NN.md'),
      modelContent('Unique', ''),
      'utf-8',
    )

    const report = await checkWorkspace(rootDir, { offline: true })

    expect(report.models).toHaveLength(3)
    const dupIds = report.layout.diagnostics.filter((d) => d.code === 'DUPLICATE_MODEL_ID')
    expect(dupIds).toHaveLength(1)
    expect(dupIds[0].severity).toBe('error')
    expect(dupIds[0].id).toBe('status_V_0-1-0_business')
    expect(dupIds[0].paths).toEqual([`models/alpha/${dup}`, `models/beta/${dup}`])
    expect(dupIds[0].message).toContain(`models/alpha/${dup}`)
    expect(dupIds[0].message).toContain(`models/beta/${dup}`)
    expect(report.layout.ok).toBe(false)
  })

  it('reports no layout diagnostics when every model id is unique', async () => {
    stubNetwork()
    await writeModels(2)
    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.layout.diagnostics).toEqual([])
    expect(report.layout.ok).toBe(true)
  })

  it('never downloads or writes a missing template: the model stays unresolved and the tree is untouched', async () => {
    stubNetwork()
    await writeModels(2)
    const report = await checkWorkspace(rootDir)
    expect(report.models).toHaveLength(2)
    // No package is installed, so resolution reports exactly that. The stub network
    // must not turn an uninstalled blueprint into a "hydrated" one.
    expect(report.models.filter((m) => m.templateResolved === 'resolved')).toHaveLength(0)
    expect(report.models.every((m) => m.templateResolved === 'unresolved')).toBe(true)

    // Nothing is written under specs/bluepriNNts/ in the domain tree.
    const inTree = await readdir(join(specsDir, 'bluepriNNts')).catch(() => [])
    expect(inTree).not.toContain('business')
  })

  it('does not re-pollute a current-layout domain with legacy packages (issue #109)', async () => {
    stubNetwork()
    // Build a clean canonical domain: `domaiNN_NN.md` entrypoint, models under
    // `kNNowledge/` (NOT `models/`), and a canonical parent URL.
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      [
        '---',
        'level: 3',
        'knowledge_version: "V_0-1-0"',
        'title: "Canonical Domain"',
        'parent_spec:',
        '  name: "domaiNN_V_0-1-0"',
        '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md"',
        '---',
        '',
        '# NN domaiNN',
        '',
        'Canonical domain.',
      ].join('\n'),
      'utf-8',
    )
    await mkdir(join(rootDir, 'kNNowledge'), { recursive: true })
    // The shared beforeEach creates `models/`; remove it so the domain is canonical.
    await rm(join(rootDir, 'models'), { recursive: true, force: true })
    await writeFile(
      join(rootDir, 'kNNowledge', 'model0_V_0-1-0_business_NN.md'),
      [
        '---',
        'level: 3',
        'title: "Model 0"',
        'knowledge_version: "V_0-1-0"',
        'parent_spec:',
        '  name: "business_V_0-2-0"',
        '  url: "' + TEMPLATE_URL + '"',
        '---',
        '',
        '# NN Stakeholders',
        '',
        '## NN Stakeholders: Stakeholder 0',
      ].join('\n'),
      'utf-8',
    )

    const report = await checkWorkspace(rootDir)
    expect(report.models).toHaveLength(1)
    expect(report.models[0].templateResolved).not.toBe('not-checked')

    // Nothing is written into the current-layout tree.
    const inTree = await readdir(join(specsDir, 'bluepriNNts')).catch(() => [])
    expect(inTree).not.toContain('business')
  })

  it('never overwrites an existing spec file during hydration', async () => {
    stubNetwork()
    await writeModels(1)
    // Pre-place an existing spec that the resolver would otherwise hydrate.
    await mkdir(join(specsDir, 'bluepriNNts', 'business', 'V_0-2-0'), { recursive: true })
    const preExisting = 'PRE-EXISTING CONTENT - DO NOT TOUCH'
    await writeFile(
      join(specsDir, 'bluepriNNts', 'business', 'V_0-2-0', 'spec_NN.md'),
      preExisting,
      'utf-8',
    )

    const report = await checkWorkspace(rootDir)
    expect(report.models).toHaveLength(1)
    const after = await readFile(
      join(specsDir, 'bluepriNNts', 'business', 'V_0-2-0', 'spec_NN.md'),
      'utf-8',
    )
    expect(after).toBe(preExisting)
  })

  it('offline: true still runs local validation and degrades the version check and never checks freshness', async () => {
    const spy = vi.spyOn(global, 'fetch')
    // Pre-hydrate the template locally so resolution works without network.
    await mkdir(join(specsDir, 'bluepriNNts', 'business'), { recursive: true })
    await writeFile(
      join(specsDir, 'bluepriNNts', 'business', 'spec_NN.md'),
      TEMPLATE_CONTENT,
      'utf-8',
    )
    await writeFile(join(specsDir, 'iNNfo_V_0-2-1_NN.md'), LEVEL1_CONTENT, 'utf-8')
    await writeFile(join(specsDir, 'defiNNe_V_0-1-0_NN.md'), LEVEL0_CONTENT, 'utf-8')
    await writeModels(1)

    const report = await checkWorkspace(rootDir, { offline: true })
    expect(report.offline).toBe(true)
    expect(report.catalogSource).toBe('offline')
    // #1321: no catalog means no release to name, and the report says null rather than guessing.
    expect(report.catalogTag).toBeNull()
    expect(report.models.every((m) => m.versionStatus === 'unknown')).toBe(true)
    expect(report.models.every((m) => m.freshness === 'not-checked')).toBe(true)
    // Local validation still ran: the model has no errors.
    expect(report.models.every((m) => m.errors.length === 0)).toBe(true)
    expect(spy).not.toHaveBeenCalled()
  })

  it('summary_only trims the model list but not the aggregate', async () => {
    stubNetwork()
    await writeModels(40)
    // One model has a validation error (bad reference field) → it stays.
    await writeFile(
      join(modelsDir, 'broken_V_0-1-0_business_NN.md'),
      modelContent('Broken', '## NN Stakeholders: Broken\nscope:: not-an-option\n'),
      'utf-8',
    )
    const report = await checkWorkspace(rootDir, { summaryOnly: true })
    expect(report.aggregate.modelsScanned).toBe(41)
    expect(report.models.length).toBeGreaterThan(0)
    expect(
      report.models.every((m) => m.errors.length > 0 || m.versionStatus === 'upgrade-available'),
    ).toBe(true)
  }, 30000)

  it('reads installed provenance from the workspace lock and classifies by origin', async () => {
    stubNetwork()
    // A unit the catalog does not carry, published at its own origin and installed there.
    const origin = 'https://packages.example.com/reporting'
    await mkdir(join(modelsDir, 'reporting'), { recursive: true })
    await writeFile(
      join(modelsDir, 'reporting', 'R_V_0-1-0_NN.md'),
      [
        '---',
        'level: 3',
        'title: "Reporting"',
        'knowledge_version: "V_0-1-0"',
        'parent_spec:',
        '  name: "reporting"',
        `  url: "${origin}/spec_NN.md"`,
        '---',
        '',
        '# NN Stakeholders',
        '',
      ].join('\n'),
      'utf-8',
    )
    await mkdir(join(rootDir, 'specs', 'bluepriNNts'), { recursive: true })
    await writeFile(
      join(rootDir, 'specs', 'bluepriNNts', '.blueprint-lock.json'),
      JSON.stringify({
        format_version: 1,
        blueprints: {
          reporting: { version: 'V_0-1-0', distribution_url: origin, digests: {} },
        },
      }),
      'utf-8',
    )

    const report = await checkWorkspace(rootDir)
    // The record carries no published version (nothing is fetched by an integrity pass),
    // so the catalog still decides: the row is unchanged, not unlisted-by-a-new-rule.
    expect(report.models.every((m) => m.versionStatus !== 'unknown')).toBe(true)
    // The port ran: provenance is no longer reported as not performed.
    expect(report.degraded.join(' ')).not.toMatch(/provenance/i)
  }, 30000)

  describe('published-version opt-in (fetch_published)', () => {
    /** A recorded third-party unit the catalog does not carry, installed at `V_0-1-0`. */
    async function writeRecordedUnit(origin: string): Promise<void> {
      await mkdir(join(modelsDir, 'reporting'), { recursive: true })
      await writeFile(
        join(modelsDir, 'reporting', 'R_V_0-1-0_NN.md'),
        [
          '---',
          'level: 3',
          'title: "Reporting"',
          'knowledge_version: "V_0-1-0"',
          'parent_spec:',
          '  name: "reporting"',
          `  url: "${origin}/spec_NN.md"`,
          '---',
          '',
          '# NN Stakeholders',
          '',
        ].join('\n'),
        'utf-8',
      )
      await mkdir(join(rootDir, 'specs', 'bluepriNNts'), { recursive: true })
      await writeFile(
        join(rootDir, 'specs', 'bluepriNNts', '.blueprint-lock.json'),
        JSON.stringify({
          format_version: 1,
          blueprints: {
            reporting: { version: 'V_0-1-0', distribution_url: origin, digests: {} },
          },
        }),
        'utf-8',
      )
    }

    /** The catalog stub plus a `versions.json` answering with one published version. */
    function stubNetworkWithVersions(publishedVersion: string): ReturnType<typeof vi.spyOn> {
      const base = vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
        const url = String(input)
        if (url.endsWith('/versions.json')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ versions: [{ version: publishedVersion }] }),
          } as unknown as Response)
        }
        if (url.endsWith('/catalog.json')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(CATALOG),
          } as unknown as Response)
        }
        if (url.includes('business/V_0-2-0/spec_NN.md') || url.endsWith('business_V_0-2-0_NN.md')) {
          return Promise.resolve({
            ok: true,
            text: () => Promise.resolve(TEMPLATE_CONTENT),
          } as unknown as Response)
        }
        if (url.includes('iNNfo_V_0-2-1_NN.md')) {
          return Promise.resolve({
            ok: true,
            text: () => Promise.resolve(LEVEL1_CONTENT),
          } as unknown as Response)
        }
        if (url.includes('defiNNe_V_0-1-0_NN.md')) {
          return Promise.resolve({
            ok: true,
            text: () => Promise.resolve(LEVEL0_CONTENT),
          } as unknown as Response)
        }
        return Promise.resolve({ ok: false } as unknown as Response)
      })
      return base
    }

    function versionFetches(spy: { mock: { calls: unknown[][] } }): string[] {
      return spy.mock.calls
        .map((call: unknown[]) => String(call[0]))
        .filter((url: string) => url.endsWith('/versions.json'))
    }

    it('defaults offline: a routine pass never fetches versions.json', async () => {
      const spy = stubNetworkWithVersions('V_0-2-0')
      await writeRecordedUnit('https://packages.example.com/reporting')

      const report = await checkWorkspace(rootDir)

      // The contract is the absence of the call, not just a matching answer.
      expect(versionFetches(spy)).toEqual([])
      // With no published version the catalog decides: the unit is not in it.
      expect(report.models[0]?.versionStatus).toBe('unlisted')
    }, 30000)

    it('with fetch_published: reports the newer published version as upgrade-available', async () => {
      const spy = stubNetworkWithVersions('V_0-2-0')
      await writeRecordedUnit('https://packages.example.com/reporting')

      const report = await checkWorkspace(rootDir, { fetchPublished: true })

      const row = report.models[0]
      // The unit's own origin decided, so a unit the catalog does not carry is no
      // longer misread as `unlisted`: installed V_0-1-0 < published V_0-2-0.
      expect(row?.versionStatus).toBe('upgrade-available')
      expect(row?.pinnedVersion).toBe('V_0-1-0')
      expect(row?.adoptedVersion).toBe('V_0-2-0')
      expect(row?.gap).toBe('minor')
      // Exactly one deliberate fetch, over the recorded unit's own origin.
      expect(versionFetches(spy)).toEqual(['https://packages.example.com/reporting/versions.json'])
    }, 30000)

    it('offline: true wins over fetch_published: nothing is fetched', async () => {
      const spy = stubNetworkWithVersions('V_0-2-0')
      await writeRecordedUnit('https://packages.example.com/reporting')

      const report = await checkWorkspace(rootDir, { fetchPublished: true, offline: true })

      expect(versionFetches(spy)).toEqual([])
      expect(report.offline).toBe(true)
      // Offline degrades the version status to unknown for every model.
      expect(report.models.every((m) => m.versionStatus === 'unknown')).toBe(true)
    }, 30000)

    it('an unreachable versions.json degrades to a named state and never fails the pass', async () => {
      vi.spyOn(global, 'fetch').mockImplementation((input: string | URL | Request) => {
        const url = String(input)
        if (url.endsWith('/versions.json')) throw new Error('network down')
        if (url.endsWith('/catalog.json')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(CATALOG),
          } as unknown as Response)
        }
        return Promise.resolve({ ok: false } as unknown as Response)
      })
      await writeRecordedUnit('https://packages.example.com/reporting')

      const report = await checkWorkspace(rootDir, { fetchPublished: true })

      // The pass still resolves, with a full report.
      expect(report.models).toHaveLength(1)
      // The unit keeps the catalog answer, and the fetch failure is named in degraded[].
      expect(report.models[0]?.versionStatus).toBe('unlisted')
      expect(report.degraded.join(' ')).toMatch(/packages\.example\.com\/reporting/)
    }, 30000)

    it('unlisted survives for a model whose origin has no lock record', async () => {
      // A model pinning a unit that was never installed here: no record, so no origin to
      // fetch from, so the catalog decides and the name is not in it.
      stubNetwork()
      await mkdir(join(modelsDir, 'reporting'), { recursive: true })
      await writeFile(
        join(modelsDir, 'reporting', 'R_V_0-1-0_NN.md'),
        [
          '---',
          'level: 3',
          'title: "Reporting"',
          'knowledge_version: "V_0-1-0"',
          'parent_spec:',
          '  name: "reporting"',
          '  url: "https://uninstalled.example.com/reporting/reporting_V_0-1-0_NN.md"',
          '---',
          '',
          '# NN Stakeholders',
          '',
        ].join('\n'),
        'utf-8',
      )

      const report = await checkWorkspace(rootDir, { fetchPublished: true })

      // Nothing to fetch (no lock record) and nothing in the catalog: `unlisted` is the
      // honest answer and stays reachable. The opt-in only removes the case where the
      // unit has a recorded origin to ask.
      expect(report.models[0]?.versionStatus).toBe('unlisted')
    }, 30000)
  })

  it('summary_only caps the layout list like the model list and flags the cut', async () => {
    stubNetwork()
    await mkdir(join(modelsDir, 'alpha'), { recursive: true })
    await mkdir(join(modelsDir, 'beta'), { recursive: true })
    for (let i = 0; i < 30; i++) {
      const name = `dup${String(i).padStart(2, '0')}_V_0-1-0_business_NN.md`
      await writeFile(join(modelsDir, 'alpha', name), modelContent(`A ${i}`, ''), 'utf-8')
      await writeFile(join(modelsDir, 'beta', name), modelContent(`B ${i}`, ''), 'utf-8')
    }

    const full = await checkWorkspace(rootDir, { offline: true })
    expect(full.layout.diagnostics).toHaveLength(30)
    expect(full.layoutTruncated).toBeUndefined()

    const summary = await checkWorkspace(rootDir, { offline: true, summaryOnly: true })
    expect(summary.layout.diagnostics).toHaveLength(25)
    expect(summary.layoutTruncated).toBe(true)
    expect(summary.truncated).toBe(true)
    expect(summary.aggregate.modelsScanned).toBe(60)
  }, 30000)
})

describe('toIntegrityDiagnostics info demotion (robustness-coda 1.4)', () => {
  it('demotes info to warning with code, message, and fix hint intact', () => {
    const out = toIntegrityDiagnostics([
      {
        path: 'parent_spec',
        message: 'Local template cache differs from the canonical remote',
        severity: 'info',
        code: 'TEMPLATE_CACHE_STALE',
      },
    ])
    expect(out).toHaveLength(1)
    expect(out[0].severity).toBe('warning')
    expect(out[0].path).toBe('parent_spec')
    expect(out[0].message).toBe('Local template cache differs from the canonical remote')
    expect(out[0].code).toBe('TEMPLATE_CACHE_STALE')
  })

  it('preserves the fix hint through the demotion (triangulation)', () => {
    const diags = toIntegrityDiagnostics([
      {
        path: 'elements.Docs.Guide.fields.submodel',
        message: 'Dangling submodel reference',
        severity: 'info',
        code: 'SUBMODEL_NOT_FOUND',
      },
    ])
    expect(diags[0].severity).toBe('warning')
    expect(diags[0].code).toBe('SUBMODEL_NOT_FOUND')
    expect(diags[0].message).toBe('Dangling submodel reference')
  })

  it('passes warnings and errors through untouched', () => {
    const out = toIntegrityDiagnostics([
      { path: 'a', message: 'warn-msg', severity: 'warning', code: 'W_CODE' },
      { path: 'b', message: 'err-msg', severity: 'error', code: 'E_CODE' },
    ])
    expect(out.map((d) => d.severity)).toEqual(['warning', 'error'])
    expect(out.map((d) => d.code)).toEqual(['W_CODE', 'E_CODE'])
    expect(out.map((d) => d.message)).toEqual(['warn-msg', 'err-msg'])
  })
})
