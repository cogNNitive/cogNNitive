import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hydrateBlueprint } from '@cognnitive/nn-core/engine/spec'
import { initDomain } from '../src/tools/init-domain.js'
import { checkDomain } from '../src/tools/check-workspace.js'
import { carryMetaSpecs, installCoreBlueprints } from './helpers/core-blueprints'

// Contract: openspec/changes/self-contained-domain/specs/blueprint-resolution/spec.md,
// "Domain Checks Report Hydration State".

const PARENT_URL = 'https://example.com/bluepriNNts/shelf/spec_NN.md'

const SHELF = (version: string) =>
  [
    '---',
    'spec_version: "V_0-5-0"',
    'level: 2',
    'parent_spec:',
    '  name: "iNNfo_V_0-10-0"',
    '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"',
    `blueprint_version: "${version}"`,
    'title: "Shelf"',
    '---',
    '',
    '# NN Concept Definition',
    '## NN Concept Definition: Book',
    'type:: list',
    '',
  ].join('\n')

const MODEL = [
  '---',
  'level: 3',
  'parent_spec:',
  '  name: "shelf"',
  `  url: "${PARENT_URL}"`,
  'knowledge_version: "V_0-1-0"',
  'title: "Library"',
  '---',
  '',
  '# NN Book',
  '## NN Book: Dune',
  '',
].join('\n')

type Report = Awaited<ReturnType<typeof checkDomain>>
const codesFor = (report: Report, code: string) =>
  report.hydration.diagnostics.filter((d) => d.code === code)

describe('check_domain reports hydration state', () => {
  let scratch: string
  let domain: string
  let globalDir: string
  let fetchSpy: ReturnType<typeof vi.spyOn>

  const installShelf = async (version: string) => {
    await mkdir(join(globalDir, 'shelf'), { recursive: true })
    await writeFile(join(globalDir, 'shelf', 'spec_NN.md'), SHELF(version))
  }

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-check-hydration-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    vi.stubEnv('INNFO_GLOBAL_DIR', globalDir)
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(globalDir)
    expect((await initDomain(domain, 'Library')).success).toBe(true)
    await writeFile(join(domain, 'kNNowledge', 'library_NN.md'), MODEL)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  it('reports BLUEPRINT_NOT_HYDRATED as an error for a bluepriNNt a model uses that the domaiNN does not carry', async () => {
    await installShelf('V_0-1-0')

    const report = await checkDomain(domain, { offline: true })

    const [diagnostic, ...rest] = codesFor(report, 'BLUEPRINT_NOT_HYDRATED')
    expect(rest).toEqual([])
    expect(diagnostic?.severity).toBe('error')
    expect(diagnostic?.message).toContain('hydrate_blueprint')
    expect(diagnostic?.meta).toMatchObject({ blueprint: 'shelf' })
    expect(diagnostic?.paths).toEqual(['kNNowledge/library_NN.md'])
    expect(report.hydration.ok).toBe(false)
  })

  it('scenario: a hydrated copy behind the global store is BLUEPRINT_UPDATE_AVAILABLE information, not an error', async () => {
    await installShelf('V_0-1-0')
    await hydrateBlueprint(domain, 'shelf')
    await installShelf('V_0-1-1')

    const report = await checkDomain(domain, { offline: true })

    expect(codesFor(report, 'BLUEPRINT_NOT_HYDRATED')).toEqual([])
    const [update, ...rest] = codesFor(report, 'BLUEPRINT_UPDATE_AVAILABLE')
    expect(rest).toEqual([])
    expect(update?.severity).toBe('info')
    expect(update?.meta).toMatchObject({
      blueprint: 'shelf',
      hydrated: 'V_0-1-0',
      available: 'V_0-1-1',
    })
    expect(report.hydration.ok).toBe(true)
  })

  it('a hydrated copy at the global store version reports nothing', async () => {
    await installShelf('V_0-1-0')
    await hydrateBlueprint(domain, 'shelf')

    const report = await checkDomain(domain, { offline: true })

    expect(report.hydration.diagnostics).toEqual([])
    expect(report.hydration.ok).toBe(true)
  })

  it('a copy with no lock entry is owned: neither missing nor behind the store', async () => {
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'shelf'), { recursive: true })
    await writeFile(join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'), SHELF('V_0-1-0'))
    carryMetaSpecs(domain, join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'))
    await installShelf('V_0-2-0')

    const report = await checkDomain(domain, { offline: true })

    expect(report.hydration.diagnostics).toEqual([])
  })

  // #1526: `business` includes five bluepriNNts a domaiNN need not carry. Each missing
  // one used to surface as a generic "could not be resolved", plus matrix source/target
  // errors that only existed because those includes never arrived.
  it('names every unhydrated include with its own hydrate call and drops the matrix noise', async () => {
    const composite = [
      '---',
      'spec_version: "V_0-5-0"',
      'level: 2',
      'parent_spec:',
      '  name: "iNNfo_V_0-10-0"',
      '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"',
      'blueprint_version: "V_0-5-3"',
      'title: "Business App"',
      'includes:',
      '  - name: "business-model"',
      '    url: "https://example.com/business-model/spec_NN.md"',
      '  - name: "metrics"',
      '    url: "https://example.com/metrics/spec_NN.md"',
      '---',
      '',
      '# NN Matrix Definition',
      '## NN Matrix Definition: Metrics-Organizational goals Matrix',
      'source:: Metrics',
      'target:: Organizational goals',
      'values:: [Max, High, Neutral, Low, Min]',
      'widget:: set',
      '',
    ].join('\n')
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'business'), { recursive: true })
    await writeFile(join(domain, 'specs', 'bluepriNNts', 'business', 'spec_NN.md'), composite)
    const model = join(domain, 'kNNowledge', 'business_NN.md')
    await writeFile(
      model,
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "business"',
        '  url: "https://example.com/business/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Library"',
        '---',
        '',
        '# NN Business',
        '## NN Business: One',
        '',
      ].join('\n'),
    )

    const report = await checkDomain(domain, { offline: true })
    const errors = report.models.flatMap((m) => m.errors)
    const missing = errors.filter((e) => e.code === 'MISSING_INCLUDE')

    expect(missing.map((e) => e.path).sort()).toEqual([
      'parent.includes.business-model',
      'parent.includes.metrics',
    ])
    for (const e of missing) {
      const name = e.path.replace('parent.includes.', '')
      expect(e.message).toContain(`hydrate_blueprint { "blueprint_name": "${name}" }`)
    }
    expect(errors.filter((e) => e.path.startsWith('parent.matrix.'))).toEqual([])
  })

  it('never fetches a model parent_spec URL, even online', async () => {
    await installShelf('V_0-1-0')
    await hydrateBlueprint(domain, 'shelf')

    await checkDomain(domain)

    const fetched = fetchSpy.mock.calls.map(([input]) => String(input))
    expect(fetched).not.toContain(PARENT_URL)
  })

  // #1525: a domaiNN built from a domain bluepriNNt package carries that package, but may not
  // carry the meta-spec it pins. The report used to answer BLUEPRINT_NOT_HYDRATED for the
  // package itself, whose remedy (hydrate_blueprint) answers BLUEPRINT_NOT_INSTALLED and never
  // clears the error. The gap is the ancestor spec, and it is named as such.
  it('#1525: a carried package whose parent spec is absent reports ANCESTOR_SPEC_NOT_CARRIED, not a dead-end hydrate', async () => {
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'Tutorias'), { recursive: true })
    await writeFile(
      join(domain, 'specs', 'bluepriNNts', 'Tutorias', 'spec_NN.md'),
      [
        '---',
        'spec_version: "V_0-4-7"',
        'level: 2',
        'title: "Tutorias"',
        'parent_spec:',
        '  name: "iNNfo_V_0-7-0"',
        '  url: "https://example.com/iNNfo_V_0-7-0_NN.md"',
        '---',
        '',
        '# NN Concept Definition',
        '## NN Concept Definition: Project',
        'type:: list',
        '',
      ].join('\n'),
      'utf-8',
    )
    await writeFile(
      join(domain, 'kNNowledge', 'library_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "Tutorias"',
        '  url: "https://example.com/Tutorias_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Library"',
        '---',
        '',
        '# NN Business',
        '## NN Business: One',
        '',
      ].join('\n'),
      'utf-8',
    )

    const report = await checkDomain(domain, { offline: true })
    const codes = new Set(report.models.flatMap((m) => m.errors).map((e) => e.code))

    // The package IS carried, so it is not a hydration failure.
    expect(codes.has('ANCESTOR_SPEC_NOT_CARRIED')).toBe(true)
    expect(codes.has('BLUEPRINT_NOT_HYDRATED')).toBe(false)
    // And nothing in the hydration section blames "Tutorias" for a spec it does not own.
    expect(codesFor(report, 'BLUEPRINT_NOT_HYDRATED')).toEqual([])

    const detail = report.models
      .flatMap((m) => m.errors)
      .find((e) => e.code === 'ANCESTOR_SPEC_NOT_CARRIED')
    expect(detail?.message).toContain('iNNfo_V_0-7-0')
    expect(detail?.message).not.toContain('hydrate_blueprint { "blueprint_name": "Tutorias" }')
  })
})
