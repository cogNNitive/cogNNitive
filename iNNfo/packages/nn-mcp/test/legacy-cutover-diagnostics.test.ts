import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { checkDomain } from '../src/tools/check-workspace.js'
import { procedureStart } from '../src/tools/procedure-record.js'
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
  process.env.INNFO_SKILLS_DIR = join(baseDir, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(async () => {
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_SKILLS_DIR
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
})
