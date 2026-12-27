import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { checkDomain } from '../src/tools/check-workspace.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { procedurePending } from '../src/tools/procedure-pending.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import { installCoreBlueprints } from './helpers/core-blueprints.js'

let baseDir: string
let globalDir: string

beforeEach(async () => {
  baseDir = await mkdtemp(join(tmpdir(), 'nn-legacy-cutover-'))
  globalDir = join(baseDir, 'global-blueprints')
  await installCoreBlueprints(globalDir)
  process.env.INNFO_GLOBAL_DIR = globalDir
  process.env.INNFO_CACHE_DIR = join(baseDir, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(async () => {
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(baseDir, { recursive: true, force: true })
})

describe('hard cutover legacy detection and fresh runs/ scaffolding (#1535)', () => {
  it('yields actionable LEGACY_EXECUTIONS_DOMAIN errors across tools (never bare RUN_NOT_FOUND or silence)', async () => {
    const legacyDomain = join(baseDir, 'legacy-executions-domain')
    const init = await initDomain(legacyDomain, 'Legacy Domain')
    expect(init.success, JSON.stringify(init.errors)).toBe(true)

    await mkdir(join(legacyDomain, 'executions', 'r-old'), { recursive: true })
    await writeFile(
      join(legacyDomain, 'executions', 'r-old', 'r-old_executions_NN.md'),
      [
        '---',
        'level: 3',
        'title: "r-old"',
        '---',
        '',
        '# NN Procedure Execution',
        '## NN Procedure Execution: r-old',
        'slug:: r-old',
        'state:: open',
      ].join('\n'),
      'utf-8',
    )
    await mkdir(join(legacyDomain, 'specs', 'bluepriNNts', 'executions'), { recursive: true })
    await writeFile(
      join(legacyDomain, 'procedures', 'sample_procedures_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures"',
        'knowledge_version: "V_0-1-0"',
        'title: "Sample"',
        '---',
        '# NN Procedure',
        '## NN Procedure: Sample',
        'slug:: sample',
        '### NN Step: Do',
        'slug:: do',
      ].join('\n'),
      'utf-8',
    )

    const report = await checkDomain(legacyDomain, { offline: true })
    const layoutErr = report.layout.diagnostics.find((d) => d.code === 'LEGACY_EXECUTIONS_DOMAIN')
    expect(report.layout.ok).toBe(false)
    expect(layoutErr?.severity).toBe('error')
    expect(layoutErr?.message).toContain('migrate-domain.js')
    expect(layoutErr?.message).toContain('--import-as-source')

    const startRes = await procedureStart(legacyDomain, { procedure: 'sample' })
    expect(startRes).toMatchObject({ ok: false, code: 'LEGACY_EXECUTIONS_DOMAIN' })
    expect((startRes as { detail: string }).detail).toContain('--import-as-source')

    const stateRes = await procedureState(legacyDomain, { run: 'r-old' })
    expect(stateRes).toMatchObject({ ok: false, code: 'LEGACY_EXECUTIONS_DOMAIN' })
    expect((stateRes as { detail: string }).detail).toContain('--import-as-source')

    const pendingAll = await procedurePending(legacyDomain, {})
    expect(pendingAll).toMatchObject({ ok: false, code: 'LEGACY_EXECUTIONS_DOMAIN' })
    expect((pendingAll as { detail: string }).detail).toContain('--import-as-source')

    const pendingOne = await procedurePending(legacyDomain, { run: 'r-old' })
    expect(pendingOne).toMatchObject({ ok: false, code: 'LEGACY_EXECUTIONS_DOMAIN' })
  })

  it('yields actionable LEGACY_WORK_STEP errors for legacy NN Work: procedures', async () => {
    const domain = join(baseDir, 'legacy-work-domain')
    const init = await initDomain(domain, 'Work Domain')
    expect(init.success, JSON.stringify(init.errors)).toBe(true)

    const procPath = 'procedures/old_work_procedures_NN.md'
    await writeFile(
      join(domain, procPath),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures"',
        '  url: "specs/bluepriNNts/procedures/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Old Work"',
        '---',
        '',
        '# NN Procedure',
        '',
        '## NN Procedure: Old Work',
        'slug:: old-work',
        '',
        '### NN Work: First',
        'slug:: first',
      ].join('\n'),
      'utf-8',
    )

    const val = await validateProcedure(domain, { path: procPath })
    expect(val.valid).toBe(false)
    const valDiag = val.errors.find((e) => e.code === 'LEGACY_WORK_STEP')
    expect(valDiag).toBeDefined()
    expect(valDiag?.message).toContain('--procedure-steps')
    expect(valDiag?.message).toContain('--import-as-source')

    const started = await procedureStart(domain, { procedure: procPath })
    expect(started).toMatchObject({ ok: false, code: 'LEGACY_WORK_STEP' })
    expect((started as { detail: string }).detail).toContain('--procedure-steps')

    const report = await checkDomain(domain, { offline: true })
    const domainDiag = report.layout.diagnostics.find((d) => d.code === 'LEGACY_WORK_STEP')
    expect(domainDiag?.severity).toBe('error')
    expect(domainDiag?.message).toContain('--procedure-steps')
  })

  it('scaffolds and writes new procedure runs to runs/ and never creates executions/', async () => {
    const freshDomain = join(baseDir, 'fresh-domain')
    const init = await initDomain(freshDomain, 'Fresh Domain')
    expect(init.success, JSON.stringify(init.errors)).toBe(true)
    expect(existsSync(join(freshDomain, 'executions'))).toBe(false)
    expect(existsSync(join(freshDomain, 'specs', 'bluepriNNts', 'executions'))).toBe(false)
    expect(existsSync(join(freshDomain, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))).toBe(true)

    const procPath = 'procedures/hello_procedures_NN.md'
    await writeFile(
      join(freshDomain, procPath),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures"',
        '  url: "specs/bluepriNNts/procedures/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Hello"',
        '---',
        '',
        '# NN Procedure',
        '',
        '## NN Procedure: Hello',
        'slug:: hello',
        'summary:: A single-step Step procedure.',
        '',
        '### NN Step: Greet',
        'slug:: greet',
        'executor:: agent',
      ].join('\n'),
      'utf-8',
    )

    const started = await procedureStart(freshDomain, {
      procedure: procPath,
      run: 'hello-run-1',
    })
    expect(started.ok, JSON.stringify(started)).toBe(true)
    expect(existsSync(join(freshDomain, 'runs', 'hello-run-1', 'hello-run-1_runs_NN.md'))).toBe(
      true,
    )
    expect(existsSync(join(freshDomain, 'executions'))).toBe(false)
  })

  it('refuses legacy Procedure Run.state and Step Request.request_status with actionable diagnostics (#1531c-1)', async () => {
    const domain = join(baseDir, 'legacy-run-fields-domain')
    const init = await initDomain(domain, 'Legacy Run Fields')
    expect(init.success, JSON.stringify(init.errors)).toBe(true)

    await mkdir(join(domain, 'runs', 'legacy-state'), { recursive: true })
    await writeFile(
      join(domain, 'runs', 'legacy-state', 'legacy-state_runs_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "runs"',
        '  url: "specs/bluepriNNts/runs/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "legacy-state"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Procedure Run]]',
        '  * [[Step Run]]',
        '',
        '# NN Procedure Run',
        '',
        '## NN Procedure Run: legacy-state',
        'slug:: legacy-state',
        'procedure:: procedures/hello_procedures_NN.md',
        'seq:: 1',
        'state:: open',
      ].join('\n'),
      'utf-8',
    )

    await mkdir(join(domain, 'runs', 'legacy-req'), { recursive: true })
    await writeFile(
      join(domain, 'runs', 'legacy-req', 'legacy-req_runs_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "runs"',
        '  url: "specs/bluepriNNts/runs/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "legacy-req"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Procedure Run]]',
        '  * [[Step Request]]',
        '',
        '# NN Procedure Run',
        '',
        '## NN Procedure Run: legacy-req',
        'slug:: legacy-req',
        'procedure:: procedures/hello_procedures_NN.md',
        'seq:: 1',
        'status:: open',
        '',
        '# NN Step Request',
        '',
        '## NN Step Request: q-001',
        'slug:: q-001',
        'action:: start',
        'step:: greet',
        'base_seq:: 1',
        'request_status:: pending',
      ].join('\n'),
      'utf-8',
    )

    const stateRes = await procedureState(domain, { run: 'legacy-state' })
    expect(stateRes).toMatchObject({ ok: false, code: 'LEGACY_RUN_STATE' })
    expect((stateRes as { detail: string }).detail).toContain('state::')
    expect((stateRes as { detail: string }).detail).toContain('--import-as-source')

    const reqRes = await procedureState(domain, { run: 'legacy-req' })
    expect(reqRes).toMatchObject({ ok: false, code: 'LEGACY_STEP_REQUEST_STATUS' })
    expect((reqRes as { detail: string }).detail).toContain('request_status::')
    expect((reqRes as { detail: string }).detail).toContain('--import-as-source')

    const pendingState = await procedurePending(domain, { run: 'legacy-state' })
    expect(pendingState).toMatchObject({ ok: false, code: 'LEGACY_RUN_STATE' })

    const pendingReq = await procedurePending(domain, { run: 'legacy-req' })
    expect(pendingReq).toMatchObject({ ok: false, code: 'LEGACY_STEP_REQUEST_STATUS' })

    const recordState = await procedureRecord(domain, { run: 'legacy-state', action: 'pause' })
    expect(recordState).toMatchObject({ ok: false, code: 'LEGACY_RUN_STATE' })

    const recordReq = await procedureRecord(domain, { run: 'legacy-req', request: 'q-001' })
    expect(recordReq).toMatchObject({ ok: false, code: 'LEGACY_STEP_REQUEST_STATUS' })

    const pendingAll = await procedurePending(domain, {})
    expect(pendingAll).toMatchObject({ ok: false, code: 'LEGACY_STEP_REQUEST_STATUS' })

    const report = await checkDomain(domain, { offline: true })
    expect(report.layout.ok).toBe(false)
    expect(report.layout.diagnostics.some((d) => d.code === 'LEGACY_RUN_STATE')).toBe(true)
    expect(report.layout.diagnostics.some((d) => d.code === 'LEGACY_STEP_REQUEST_STATUS')).toBe(
      true,
    )
  })

  it('refuses legacy Synchronization.state, Source.source_model, and Artifact.artifact_model in checkDomain (#1531c-1)', async () => {
    const domain = join(baseDir, 'legacy-catalog-fields-domain')
    const init = await initDomain(domain, 'Legacy Catalog Fields')
    expect(init.success, JSON.stringify(init.errors)).toBe(true)

    await mkdir(join(domain, 'sources'), { recursive: true })
    await writeFile(
      join(domain, 'sources', 'sources_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "sources"',
        '  url: "specs/bluepriNNts/sources/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Sources"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Source]]',
        '* [[Synchronization]]',
        '',
        '# NN Source',
        '',
        '## NN Source: Old Doc',
        'summary:: Old source.',
        'source_model:: sources/import/old.md',
        '',
        '# NN Synchronization',
        '',
        '## NN Synchronization: Org',
        'alias:: org',
        'origin_uri:: ../org',
        'kind:: folder',
        'state:: paused',
      ].join('\n'),
      'utf-8',
    )

    await mkdir(join(domain, 'artifacts'), { recursive: true })
    await writeFile(
      join(domain, 'artifacts', 'artifacts_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "artifacts"',
        '  url: "specs/bluepriNNts/artifacts/spec_NN.md"',
        'knowledge_version: "V_0-1-0"',
        'title: "Artifacts"',
        '---',
        '',
        '# NN index',
        '',
        '* [[Artifact]]',
        '',
        '# NN Artifact',
        '',
        '## NN Artifact: Old Report',
        'format:: model',
        'status:: verified',
        'artifact_model:: artifacts/models/report_NN.md',
      ].join('\n'),
      'utf-8',
    )

    const report = await checkDomain(domain, { offline: true })
    expect(report.layout.ok).toBe(false)
    const codes = report.layout.diagnostics.map((d) => d.code)
    expect(codes).toContain('LEGACY_SYNCHRONIZATION_STATE')
    expect(codes).toContain('LEGACY_SOURCE_MODEL')
    expect(codes).toContain('LEGACY_ARTIFACT_MODEL')
    for (const code of [
      'LEGACY_SYNCHRONIZATION_STATE',
      'LEGACY_SOURCE_MODEL',
      'LEGACY_ARTIFACT_MODEL',
    ]) {
      const diag = report.layout.diagnostics.find((d) => d.code === code)
      expect(diag?.message).toContain('--import-as-source')
    }
  })

  it('reports a retired NN Models manifest section as LEGACY_MANIFEST_SECTION', async () => {
    const domain = join(baseDir, 'legacy-manifest-domain')
    await initDomain(domain, 'Legacy Manifest')
    await writeFile(join(domain, 'domaiNN_NN.md'), '# NN Models\n', 'utf-8')

    const report = await checkDomain(domain, { offline: true })

    const diag = report.layout.diagnostics.find((d) => d.code === 'LEGACY_MANIFEST_SECTION')
    expect(diag?.severity).toBe('error')
    expect(diag?.message).toContain('NN kNNowledge')
  })
})
