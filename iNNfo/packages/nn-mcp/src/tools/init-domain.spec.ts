import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readFile, readdir, rm, stat } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { parseKnowledge } from '@cognnitive/nn-core'
import { initDomain } from './init-domain'
import { checkDomain } from './check-workspace'
import { validateKnowledge } from '@cognnitive/nn-core/engine/validate'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { proposeChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { SPEC_L0, SPEC_L1 } from '../../test/helpers/scaffold-fixtures'
import { installCoreBlueprints } from '../../test/helpers/core-blueprints'
import { DOMAIN_CORE_BLUEPRINTS } from '@cognnitive/nn-core'
import { digestTree, readLock } from '@cognnitive/nn-core/engine/blueprint-lock'
import { existsSync } from 'node:fs'
import { rename } from 'node:fs/promises'

const base = join(import.meta.dirname!, '..', '..', 'temp-test-init-domain')
const domainDir = join(base, 'acme-domain')
const DOMAIN_SPEC = readFileSync(
  join(
    import.meta.dirname!,
    '..',
    '..',
    '..',
    '..',
    'specs',
    'bluepriNNts',
    'domaiNN',
    'spec_NN.md',
  ),
  'utf-8',
)
const BUSINESS = `---
blueprint_version: "V_0-2-0"
level: 2
title: "Local Business"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "https://example.com/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition

## NN Concept Definition: Work
type:: list
`

/** Offline specs for the domain created by the tool (written AFTER init: it needs an empty dir). */
async function stubSpecs(root: string) {
  const specs = join(root, 'specs')
  await mkdir(specs, { recursive: true })
  await writeFile(join(specs, 'iNNfo_V_0-3-0_NN.md'), SPEC_L1, 'utf-8')
  await writeFile(join(specs, 'defiNNition_V_0-1-0_NN.md'), SPEC_L0, 'utf-8')
  await writeFile(join(specs, 'domaiNN_NN.md'), DOMAIN_SPEC, 'utf-8')
  await writeFile(join(specs, 'business_V_0-2-0_NN.md'), BUSINESS, 'utf-8')
}

const globalDir = join(base, '.global')

beforeEach(async () => {
  vi.stubEnv('NN_AUTHOR', 'tester')
  vi.stubEnv('INNFO_GLOBAL_DIR', globalDir)
  process.env.INNFO_CACHE_DIR = join(base, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  await rm(base, { recursive: true, force: true })
  await mkdir(base, { recursive: true })
  await installCoreBlueprints(globalDir)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(base, { recursive: true, force: true })
})

describe('init_domain ancestors', () => {
  it('writes the ancestor specs, and check_domain flags a domain that lost one', async () => {
    const result = await initDomain(domainDir, 'ACME')
    expect(result.success).toBe(true)
    const specs = await readdir(join(domainDir, 'specs'))
    // The scaffold's ancestors, plus the meta-specs the core bluepriNNts pin (hydration).
    expect(specs).toEqual(
      expect.arrayContaining([
        'bluepriNNts',
        'defiNNition_V_0-1-0_NN.md',
        'iNNfo_V_0-10-0_NN.md',
        'iNNfo_V_0-6-0_NN.md',
        'iNNfo_V_0-9-0_NN.md',
      ]),
    )

    const intact = await checkDomain(domainDir, { offline: true })
    expect(intact.layout.diagnostics.filter((d) => d.code === 'ANCESTOR_SPEC_MISSING')).toEqual([])

    for (const file of specs.filter((f) => f.startsWith('iNNfo_V_'))) {
      await rm(join(domainDir, 'specs', file))
    }
    const lost = await checkDomain(domainDir, { offline: true })
    const missing = lost.layout.diagnostics.filter((d) => d.code === 'ANCESTOR_SPEC_MISSING')
    expect(missing).toHaveLength(1)
    expect(missing[0].severity).toBe('warning')
    expect(missing[0].message).toContain('iNNfo')
    expect(lost.layout.ok).toBe(true)
  })
})

// Contract: openspec/changes/self-contained-domain/specs/blueprint-resolution/spec.md,
// "A New DomaiNN Carries Its Core BluepriNNts".
describe('init_domain core bluepriNNts', () => {
  const blueprintsDir = () => join(domainDir, 'specs', 'bluepriNNts')

  it('hydrates every core bluepriNNt flat, each with a domaiNN lock entry', async () => {
    expect([...DOMAIN_CORE_BLUEPRINTS].sort()).toEqual(
      [
        'domaiNN',
        'changes',
        'sources',
        'sidecar',
        'artifacts',
        'procedures',
        'runs',
        'users',
        'blank',
      ].sort(),
    )
    const result = await initDomain(domainDir, 'ACME')
    expect(result.success, JSON.stringify(result.errors)).toBe(true)
    expect(result.hydrated?.map((h) => h.name)).toEqual([...DOMAIN_CORE_BLUEPRINTS])

    const lock = readLock(blueprintsDir())
    expect(lock.ok).toBe(true)
    for (const name of DOMAIN_CORE_BLUEPRINTS) {
      const folder = join(blueprintsDir(), name)
      expect(existsSync(join(folder, 'spec_NN.md')), name).toBe(true)
      expect(
        (await readdir(folder)).some((n) => /^V_/.test(n)),
        name,
      ).toBe(false)
      expect(lock.blueprints[name]?.version, name).toMatch(/^V_\d+-\d+-\d+$/)
      expect(lock.blueprints[name]?.digests, name).toEqual(digestTree(folder))
    }
  })

  it('refuses before writing anything when a core bluepriNNt is not installed, naming the install command', async () => {
    await rm(join(globalDir, 'runs'), { recursive: true, force: true })

    const result = await initDomain(domainDir, 'ACME')

    expect(result.success).toBe(false)
    expect(result.errors?.[0].code).toBe('BLUEPRINT_NOT_INSTALLED')
    expect(result.errors?.[0].message).toContain('skills-manager.js install --blueprint runs')
    expect(existsSync(domainDir)).toBe(false)
  })

  it('scenario: a new domaiNN checks clean with the global store gone and no network', async () => {
    expect((await initDomain(domainDir, 'ACME')).success).toBe(true)
    expect(existsSync(join(domainDir, 'executions'))).toBe(false)
    expect(existsSync(join(domainDir, 'specs', 'bluepriNNts', 'runs', 'spec_NN.md'))).toBe(true)
    expect(existsSync(join(domainDir, 'specs', 'bluepriNNts', 'executions'))).toBe(false)
    await rename(globalDir, `${globalDir}-away`)

    const report = await checkDomain(domainDir, { offline: true })
    expect(JSON.stringify(report)).not.toMatch(/"severity":"error"/)
    const validation = await validateKnowledge(domainDir, 'domaiNN')
    expect(validation.errors).toEqual([])
  })
})

describe('init_domain', () => {
  it('scaffolds an empty conformant domaiNN', async () => {
    const result = await initDomain(domainDir, 'ACME')
    expect(result.success).toBe(true)
    expect(result.workspace_id).toBe('acme')

    for (const dir of [
      'kNNowledge',
      'sources/import',
      'sources/conversations',
      'conversations',
      'artifacts',
      'procedures',
      'staging',
      'changes',
    ]) {
      expect((await stat(join(domainDir, dir))).isDirectory(), dir).toBe(true)
    }
    expect(await readFile(join(domainDir, '.gitattributes'), 'utf-8')).toBe('* -text\n')
    expect((await readdir(domainDir)).filter((f) => f.endsWith('.tmp'))).toEqual([])

    await stubSpecs(domainDir)
    const report = await checkDomain(domainDir, { offline: true })
    const text = JSON.stringify(report)
    expect(text).not.toMatch(/"severity":"error"/)

    const validation = await validateKnowledge(domainDir, 'domaiNN')
    expect(validation.errors).toEqual([])
    expect(validation.valid).toBe(true)
    const manifest = parseKnowledge(await readFile(join(domainDir, 'domaiNN_NN.md'), 'utf-8'))
    expect(manifest.frontmatter.parent_spec?.name).toBe('domaiNN')
  })

  it('refuses a non-empty directory and writes nothing', async () => {
    await mkdir(domainDir, { recursive: true })
    await writeFile(join(domainDir, 'notes.txt'), 'keep me', 'utf-8')

    const result = await initDomain(domainDir, 'ACME')

    expect(result.success).toBe(false)
    expect(result.errors?.[0].code).toBe('DOMAIN_DIR_NOT_EMPTY')
    expect(await readdir(domainDir)).toEqual(['notes.txt'])
  })

  it('accepts an existing empty directory', async () => {
    await mkdir(domainDir, { recursive: true })
    expect((await initDomain(domainDir, 'ACME', 'acme-ws')).workspace_id).toBe('acme-ws')
  })

  it.each(['desktop.ini', 'Thumbs.db', '.DS_Store', 'DESKTOP.INI'])(
    'scaffolds over a directory holding only the OS shell file %s',
    async (shellFile) => {
      await mkdir(domainDir, { recursive: true })
      await writeFile(join(domainDir, shellFile), '[.ShellClassInfo]\r\n', 'utf-8')

      const result = await initDomain(domainDir, 'ACME')

      expect(result.success).toBe(true)
      // The shell file is left alone; the scaffold lands beside it.
      expect(await readdir(domainDir)).toContain(shellFile)
      expect((await stat(join(domainDir, 'kNNowledge'))).isDirectory()).toBe(true)
    },
  )

  it('still refuses a directory holding a shell file plus real content', async () => {
    await mkdir(domainDir, { recursive: true })
    await writeFile(join(domainDir, 'desktop.ini'), '[.ShellClassInfo]\r\n', 'utf-8')
    await writeFile(join(domainDir, 'notes.txt'), 'keep me', 'utf-8')

    const result = await initDomain(domainDir, 'ACME')

    expect(result.success).toBe(false)
    expect(result.errors?.[0].code).toBe('DOMAIN_DIR_NOT_EMPTY')
    expect(await readdir(domainDir)).not.toContain('kNNowledge')
  })

  it('rejects a missing name and an unsafe workspace_id', async () => {
    expect((await initDomain(domainDir, '  ')).success).toBe(false)
    expect((await initDomain(domainDir, 'ACME', '../evil')).errors?.[0].code).toBe(
      'INVALID_ARGUMENT',
    )
  })

  it('an add_model changeset then applies into the new domain, and propose_changeset names it by workspace_id', async () => {
    await initDomain(domainDir, 'ACME')
    await stubSpecs(domainDir)

    const proposed = await proposeChangeset(
      domainDir,
      {
        operations: [
          {
            op: 'add_model',
            target: 'strategy',
            blueprint_name: 'business_V_0-2-0',
            blueprint_url: 'specs/business_V_0-2-0_NN.md',
          },
        ],
        open: false,
      },
      {
        writer: async () => ({
          path: join(domainDir, 'domaiNN_console.html'),
          status: 'written',
          opened: false,
        }),
      },
    )
    expect(proposed.success).toBe(true)
    expect(proposed.changeset).toMatch(/^changes\/acme_tester_/)

    const applied = await applyChange(domainDir, proposed.changeset!)
    expect(applied.status).toBe('applied')
    expect((await stat(join(domainDir, 'kNNowledge', 'strategy_business_NN.md'))).isFile()).toBe(
      true,
    )
  })
})
