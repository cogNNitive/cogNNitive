import { describe, it, expect, vi } from 'vitest'
import {
  buildWorkspaceIntegrityReport,
  summarizeWorkspaceIntegrity,
  type WorkspaceIntegrityPorts,
  type WorkspaceModelRef,
  type ModelIntegrityReport,
  type TemplateResolutionResult,
  type IntegrityDiagnostic,
  type UnitProvenance,
} from './report.js'
import type { TemplateCatalog } from './versionStatus.js'

const CANON =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts'

const CATALOG: TemplateCatalog = {
  blueprints: {
    business: {
      name: 'business',
      adopted: 'V_0-2-0',
      versions: [{ blueprint_version: 'V_0-1-0' }, { blueprint_version: 'V_0-2-0' }],
    },
  },
}

function model(path: string, version: string | null): WorkspaceModelRef {
  return {
    path,
    id: path.replace(/\.md$/, ''),
    parentUrl: version ? `${CANON}/business/business_${version}_NN.md` : null,
    parentName: version ? 'business' : null,
  }
}

type DiagnosticMap = Map<string, { errors: IntegrityDiagnostic[]; warnings: IntegrityDiagnostic[] }>

interface FakePortOptions {
  models?: WorkspaceModelRef[]
  diagnostics?: DiagnosticMap
  catalog?: TemplateCatalog | null
  catalogSource?: 'in-repo' | 'remote' | 'offline'
  withResolve?: boolean
  withFreshness?: boolean
  freshnessResult?: 'fresh' | 'stale' | 'unknown'
  provenance?: Map<string, UnitProvenance>
}

function fakePorts(opts: FakePortOptions = {}): WorkspaceIntegrityPorts {
  const models = opts.models ?? [
    model('models/A_V_0-2-0_business_NN.md', 'V_0-2-0'),
    model('models/B_V_0-1-0_business_NN.md', 'V_0-1-0'),
  ]
  const ports: WorkspaceIntegrityPorts = {
    discoverModels: async () => models,
    validateAll: async () =>
      opts.diagnostics ?? new Map(models.map((m) => [m.path, { errors: [], warnings: [] }])),
    fetchCatalog: async () => ({
      catalog: opts.catalog === undefined ? CATALOG : opts.catalog,
      source: opts.catalogSource ?? (opts.catalog === null ? 'offline' : 'remote'),
    }),
  }
  if (opts.withResolve) {
    ports.resolveBlueprint = async (m): Promise<TemplateResolutionResult> => ({
      outcome: 'resolved',
      tier: 'workspace-flat',
      localContent: `bytes:${m.parentUrl}`,
    })
  }
  if (opts.withFreshness) {
    ports.checkFreshness = async () => opts.freshnessResult ?? 'fresh'
  }
  if (opts.provenance) {
    const byPath = opts.provenance
    ports.readProvenance = async (m) => byPath.get(m.path) ?? null
  }
  return ports
}

describe('buildWorkspaceIntegrityReport', () => {
  it('produces one per-model row per discovered model with all required fields', async () => {
    const report = await buildWorkspaceIntegrityReport(fakePorts())
    expect(report.models.map((m) => m.path)).toEqual([
      'models/A_V_0-2-0_business_NN.md',
      'models/B_V_0-1-0_business_NN.md',
    ])
    for (const row of report.models) {
      expect(row).toHaveProperty('versionStatus')
      expect(row).toHaveProperty('gap')
      expect(row).toHaveProperty('templateResolved')
      expect(row).toHaveProperty('freshness')
      expect(Array.isArray(row.errors)).toBe(true)
      expect(Array.isArray(row.warnings)).toBe(true)
    }
  })

  it('classifies each model through the shared classifier', async () => {
    const report = await buildWorkspaceIntegrityReport(fakePorts())
    const byPath = Object.fromEntries(report.models.map((m) => [m.path, m]))
    expect(byPath['models/A_V_0-2-0_business_NN.md'].versionStatus).toBe('current')
    expect(byPath['models/B_V_0-1-0_business_NN.md'].versionStatus).toBe('upgrade-available')
    expect(byPath['models/B_V_0-1-0_business_NN.md'].gap).toBe('minor')
  })

  it('reports the aggregate with per-status counts and an error count', async () => {
    const diagnostics: DiagnosticMap = new Map([
      [
        'models/A_V_0-2-0_business_NN.md',
        {
          errors: [{ path: 'models/A', message: 'boom', severity: 'error' as const }],
          warnings: [],
        },
      ],
      [
        'models/B_V_0-1-0_business_NN.md',
        {
          errors: [],
          warnings: [{ path: 'models/B', message: 'meh', severity: 'warning' as const }],
        },
      ],
    ])
    const report = await buildWorkspaceIntegrityReport(fakePorts({ diagnostics }))
    expect(report.aggregate.modelsScanned).toBe(2)
    expect(report.aggregate.invalid).toBe(1)
    expect(report.aggregate.withWarnings).toBe(1)
    expect(report.aggregate.versionStatus.current).toBe(1)
    expect(report.aggregate.versionStatus['upgrade-available']).toBe(1)
  })

  it('carries validation diagnostics unfiltered onto each per-model row', async () => {
    const diagnostics: DiagnosticMap = new Map([
      [
        'models/A_V_0-2-0_business_NN.md',
        {
          errors: [{ path: 'models/A', message: 'broken ref to B', severity: 'error' as const }],
          warnings: [],
        },
      ],
      ['models/B_V_0-1-0_business_NN.md', { errors: [], warnings: [] }],
    ])
    const report = await buildWorkspaceIntegrityReport(fakePorts({ diagnostics }))
    const a = report.models.find((m) => m.path === 'models/A_V_0-2-0_business_NN.md')!
    expect(a.errors).toHaveLength(1)
    expect((a.errors[0] as { message: string }).message).toBe('broken ref to B')
  })

  it('degrades optional ports to not-checked and records why in degraded[]', async () => {
    const report = await buildWorkspaceIntegrityReport(fakePorts())
    expect(report.models.every((m) => m.templateResolved === 'not-checked')).toBe(true)
    expect(report.models.every((m) => m.freshness === 'not-checked')).toBe(true)
    expect(report.degraded.join(' ')).toMatch(/resolution/i)
    expect(report.degraded.join(' ')).toMatch(/freshness/i)
  })

  it('uses the resolveBlueprint outcome and tier when the port is present', async () => {
    const report = await buildWorkspaceIntegrityReport(fakePorts({ withResolve: true }))
    expect(report.models.every((m) => m.templateResolved === 'resolved')).toBe(true)
    expect(report.models.every((m) => m.templateTier === 'workspace-flat')).toBe(true)
  })

  it('marks the pass offline and every model unknown when the catalog is null', async () => {
    const report = await buildWorkspaceIntegrityReport(
      fakePorts({ catalog: null, catalogSource: 'offline' }),
    )
    expect(report.offline).toBe(true)
    expect(report.catalogSource).toBe('offline')
    expect(report.models.every((m) => m.versionStatus === 'unknown')).toBe(true)
    expect(report.models.every((m) => m.gap === 'none')).toBe(true)
    expect(report.aggregate.versionStatus.unknown).toBe(2)
  })

  it('degrades freshness to offline when the catalog is null even with the freshness port', async () => {
    const report = await buildWorkspaceIntegrityReport(
      fakePorts({ catalog: null, withResolve: true, withFreshness: true }),
    )
    expect(report.models.every((m) => m.freshness === 'offline')).toBe(true)
  })

  it('never rejects when validateAll throws — it degrades instead', async () => {
    const ports = fakePorts()
    ports.validateAll = async () => {
      throw new Error('parser exploded')
    }
    const report = await buildWorkspaceIntegrityReport(ports)
    expect(report.models).toHaveLength(2)
    expect(report.models.every((m) => m.errors.length === 0)).toBe(true)
    expect(report.degraded.join(' ')).toMatch(/valid/i)
  })

  it('never rejects when fetchCatalog throws — it falls back to offline', async () => {
    const ports = fakePorts()
    ports.fetchCatalog = async () => {
      throw new Error('network down')
    }
    const report = await buildWorkspaceIntegrityReport(ports)
    expect(report.offline).toBe(true)
    expect(report.catalogSource).toBe('offline')
    expect(report.models.every((m) => m.versionStatus === 'unknown')).toBe(true)
  })

  it('never rejects when resolveBlueprint throws — that model is unresolved', async () => {
    const ports = fakePorts({ withResolve: true })
    ports.resolveBlueprint = async () => {
      throw new Error('resolver blew up')
    }
    const report = await buildWorkspaceIntegrityReport(ports)
    expect(report.models.every((m) => m.templateResolved === 'unresolved')).toBe(true)
  })

  it('reports an omitted provenance port as degraded and keeps the catalog answer', async () => {
    const withoutPort = await buildWorkspaceIntegrityReport(fakePorts())
    expect(withoutPort.degraded.join(' ')).toMatch(/provenance/i)
    // Same answer as the classifier without provenance: the port is additive only.
    const byPath = Object.fromEntries(withoutPort.models.map((m) => [m.path, m]))
    expect(byPath['models/A_V_0-2-0_business_NN.md'].versionStatus).toBe('current')
    expect(byPath['models/B_V_0-1-0_business_NN.md'].versionStatus).toBe('upgrade-available')
  })

  it('a model with no provenance record classifies exactly as the catalog says', async () => {
    const provenance = new Map<string, UnitProvenance>()
    const withPort = await buildWorkspaceIntegrityReport(fakePorts({ provenance }))
    const withoutPort = await buildWorkspaceIntegrityReport(fakePorts())
    expect(withPort.models).toEqual(withoutPort.models)
    expect(withPort.degraded.join(' ')).not.toMatch(/provenance/i)
  })

  it('a recorded model decides from its own origin, not the catalog', async () => {
    // A unit the catalog does not carry, recorded with a published version.
    const url = 'https://packages.example.com/reporting'
    const models: WorkspaceModelRef[] = [
      {
        path: 'models/R_V_0-1-0_reporting_NN.md',
        id: 'R',
        parentUrl: url,
        parentName: 'reporting',
      },
    ]
    const provenance = new Map<string, UnitProvenance>([
      [
        'models/R_V_0-1-0_reporting_NN.md',
        { channel: 'third-party-a', thirdParty: true, installed: 'V_0-1-0', published: 'V_0-2-0' },
      ],
    ])
    const report = await buildWorkspaceIntegrityReport(fakePorts({ models, provenance }))
    const row = report.models[0]
    expect(row.versionStatus).toBe('upgrade-available')
    expect(row.pinnedVersion).toBe('V_0-1-0')
    expect(row.adoptedVersion).toBe('V_0-2-0')
  })

  it('never rejects when readProvenance throws — that model falls back to the catalog', async () => {
    const ports = fakePorts()
    ports.readProvenance = async () => {
      throw new Error('lock unreadable')
    }
    const report = await buildWorkspaceIntegrityReport(ports)
    const byPath = Object.fromEntries(report.models.map((m) => [m.path, m]))
    expect(byPath['models/B_V_0-1-0_business_NN.md'].versionStatus).toBe('upgrade-available')
  })

  it('never rejects when checkFreshness throws — that URL is unknown', async () => {
    const ports = fakePorts({ withResolve: true, withFreshness: true })
    ports.checkFreshness = async () => {
      throw new Error('fetch failed')
    }
    const report = await buildWorkspaceIntegrityReport(ports)
    expect(report.models.every((m) => m.freshness === 'unknown')).toBe(true)
  })

  it('deduplicates freshness fetches by template URL', async () => {
    const models = [
      model('models/A_V_0-1-0_business_NN.md', 'V_0-1-0'),
      model('models/B_V_0-1-0_business_NN.md', 'V_0-1-0'),
      model('models/C_V_0-2-0_business_NN.md', 'V_0-2-0'),
      model('models/D_V_0-2-0_business_NN.md', 'V_0-2-0'),
      model('models/E_V_0-1-0_business_NN.md', 'V_0-1-0'),
      model('models/F_V_0-2-0_business_NN.md', 'V_0-2-0'),
    ]
    const ports = fakePorts({ models, withResolve: true, withFreshness: true })
    const spy = vi.fn(async (url: string) =>
      url.includes('V_0-1-0') ? ('stale' as const) : ('fresh' as const),
    )
    ports.checkFreshness = spy
    const report = await buildWorkspaceIntegrityReport(ports)
    // 6 models, 2 distinct URLs → at most 2 fetches
    expect(spy).toHaveBeenCalledTimes(2)
    const byPath = Object.fromEntries(report.models.map((m) => [m.path, m]))
    expect(byPath['models/A_V_0-1-0_business_NN.md'].freshness).toBe('stale')
    expect(byPath['models/C_V_0-2-0_business_NN.md'].freshness).toBe('fresh')
  })

  it('caps freshness concurrency at the configured limit', async () => {
    const models = Array.from({ length: 12 }, (_, i) => ({
      path: `models/M${i}_V_0-1-0_business_NN.md`,
      parentUrl: `${CANON}/t${i}/t${i}_V_0-1-0_NN.md`,
      parentName: `t${i}`,
    }))
    const ports = fakePorts({ models, withResolve: true, withFreshness: true })
    let inFlight = 0
    let maxInFlight = 0
    ports.checkFreshness = async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 10))
      inFlight--
      return 'fresh'
    }
    await buildWorkspaceIntegrityReport(ports, { freshnessConcurrency: 3 })
    expect(maxInFlight).toBeLessThanOrEqual(3)
    expect(maxInFlight).toBeGreaterThan(1)
  })

  it('defaults freshness concurrency to 4', async () => {
    const models = Array.from({ length: 12 }, (_, i) => ({
      path: `models/M${i}_V_0-1-0_business_NN.md`,
      parentUrl: `${CANON}/t${i}/t${i}_V_0-1-0_NN.md`,
      parentName: `t${i}`,
    }))
    const ports = fakePorts({ models, withResolve: true, withFreshness: true })
    let inFlight = 0
    let maxInFlight = 0
    ports.checkFreshness = async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 10))
      inFlight--
      return 'fresh'
    }
    await buildWorkspaceIntegrityReport(ports)
    expect(maxInFlight).toBeLessThanOrEqual(4)
    expect(maxInFlight).toBeGreaterThan(1)
  })

  it('stamps generatedAt from the injected clock', async () => {
    const fixed = new Date('2026-09-07T12:00:00.000Z')
    const report = await buildWorkspaceIntegrityReport(fakePorts(), { now: () => fixed })
    expect(report.generatedAt).toBe('2026-09-07T12:00:00.000Z')
    expect(report.schemaVersion).toBe(1)
  })
})

// #1321 item 4: `catalogSource` says WHERE the catalog came from, never WHICH release it
// classifies against. A consumer that lands on a stale endpoint gets a confident answer and no
// way to see its age. The tag is derived from the `release_tag` already on every entry, so it
// costs no generator change and stays deterministic — a wall-clock stamp would make
// `blueprint-catalog --check` drift on every run.
describe('catalogTag (#1321 item 4)', () => {
  const tagged = (tags: Array<string | undefined>): TemplateCatalog => ({
    blueprints: Object.fromEntries(
      tags.map((tag, i) => [
        `bp${i}`,
        {
          name: `bp${i}`,
          adopted: 'V_0-1-0',
          versions: [{ blueprint_version: 'V_0-1-0' }],
          ...(tag === undefined ? {} : { release_tag: tag }),
        },
      ]),
    ),
  })

  it('reports the one release tag the entries agree on', async () => {
    const report = await buildWorkspaceIntegrityReport(
      fakePorts({ catalog: tagged(['blueprints-v0.159.1', 'blueprints-v0.159.1']) }),
    )
    expect(report.catalogTag).toBe('blueprints-v0.159.1')
  })

  it('reports null and says so when the catalog mixes releases', async () => {
    const report = await buildWorkspaceIntegrityReport(
      fakePorts({ catalog: tagged(['blueprints-v0.159.1', 'blueprints-v0.158.0']) }),
    )
    // Two truths in one file is a real signal, not a tag to pick arbitrarily.
    expect(report.catalogTag).toBeNull()
    expect(report.degraded.some((d) => /catalog mixes \d+ releases/i.test(d))).toBe(true)
  })

  it('reports null when no entry carries a tag', async () => {
    const report = await buildWorkspaceIntegrityReport(
      fakePorts({ catalog: tagged([undefined, undefined]) }),
    )
    expect(report.catalogTag).toBeNull()
  })

  it('reports null when the catalog is offline, so the gap is never hidden', async () => {
    const report = await buildWorkspaceIntegrityReport(fakePorts({ catalog: null }))
    expect(report.catalogSource).toBe('offline')
    expect(report.catalogTag).toBeNull()
  })
})

describe('summarizeWorkspaceIntegrity', () => {
  it('is pure and re-summarises a filtered model list', () => {
    const rows: ModelIntegrityReport[] = [
      {
        path: 'a',
        template: 'business',
        pinnedVersion: 'V_0-1-0',
        adoptedVersion: 'V_0-2-0',
        versionStatus: 'upgrade-available',
        gap: 'minor',
        templateResolved: 'resolved',
        freshness: 'fresh',
        errors: [{ path: 'a', message: 'x', severity: 'error' }],
        warnings: [],
      },
      {
        path: 'b',
        template: 'business',
        pinnedVersion: 'V_0-2-0',
        adoptedVersion: 'V_0-2-0',
        versionStatus: 'current',
        gap: 'same',
        templateResolved: 'not-checked',
        freshness: 'not-checked',
        errors: [],
        warnings: [{ path: 'b', message: 'y', severity: 'warning' }],
      },
    ]
    const agg = summarizeWorkspaceIntegrity(rows)
    expect(agg.modelsScanned).toBe(2)
    expect(agg.invalid).toBe(1)
    expect(agg.withWarnings).toBe(1)
    expect(agg.versionStatus['upgrade-available']).toBe(1)
    expect(agg.versionStatus.current).toBe(1)
    expect(agg.templateResolution.resolved).toBe(1)
    expect(agg.templateResolution['not-checked']).toBe(1)
    expect(agg.freshness.fresh).toBe(1)

    // filtered re-summary
    const filtered = summarizeWorkspaceIntegrity(rows.filter((r) => r.errors.length > 0))
    expect(filtered.modelsScanned).toBe(1)
    expect(filtered.invalid).toBe(1)
  })
})
