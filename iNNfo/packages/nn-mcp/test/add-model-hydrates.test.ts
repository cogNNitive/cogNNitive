import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLock } from '@cognnitive/nn-core/engine/blueprint-lock'
import { initDomain } from '../src/tools/init-domain.js'
import { proposeChangeset } from '../src/tools/propose-changeset.js'
import { applyChange } from '../src/tools/apply-change.js'
import { carryMetaSpecs, installCoreBlueprints } from './helpers/core-blueprints'

// Contract: openspec/changes/self-contained-domain/specs/blueprint-resolution/spec.md,
// "Adding A Model Hydrates Its BluepriNNt".

const SHELF_SPEC = [
  '---',
  'spec_version: "V_0-5-0"',
  'level: 2',
  'parent_spec:',
  '  name: "iNNfo_V_0-10-0"',
  '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"',
  'blueprint_version: "V_0-1-0"',
  'title: "Shelf"',
  '---',
  '',
  '# NN Concept Definition',
  '## NN Concept Definition: Book',
  'type:: list',
  '',
].join('\n')

const ADD_LIBRARY = {
  op: 'add_model',
  target: 'library',
  blueprint_name: 'shelf',
  blueprint_url: 'specs/bluepriNNts/shelf/spec_NN.md',
}

describe('add_model hydrates the bluepriNNt the domaiNN does not carry', () => {
  let scratch: string
  let domain: string
  let globalDir: string

  const propose = async () => {
    const proposed = await proposeChangeset(
      domain,
      { operations: [ADD_LIBRARY], open: false },
      {
        writer: async () => ({
          path: join(domain, 'domaiNN_console.html'),
          status: 'written',
          opened: false,
        }),
      },
    )
    expect(proposed.success, JSON.stringify(proposed.errors)).toBe(true)
    return proposed.changeset!
  }

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-add-model-hydrates-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    vi.stubEnv('INNFO_GLOBAL_DIR', globalDir)
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(globalDir)
    expect((await initDomain(domain, 'Library')).success).toBe(true)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  it('scenario: adding the first model of an installed bluepriNNt hydrates it with a lock entry', async () => {
    await mkdir(join(globalDir, 'shelf'), { recursive: true })
    await writeFile(join(globalDir, 'shelf', 'spec_NN.md'), SHELF_SPEC)
    const changeset = await propose()

    const applied = await applyChange(domain, changeset)

    expect(applied.status, JSON.stringify(applied.errors)).toBe('applied')
    expect(applied.hydratedBlueprints).toEqual([{ name: 'shelf', version: 'V_0-1-0' }])
    const blueprints = join(domain, 'specs', 'bluepriNNts')
    expect(existsSync(join(blueprints, 'shelf', 'spec_NN.md'))).toBe(true)
    expect(readLock(blueprints).blueprints.shelf?.version).toBe('V_0-1-0')
    expect(existsSync(join(domain, 'specs', 'iNNfo_V_0-10-0_NN.md'))).toBe(true)
    expect(existsSync(join(domain, 'kNNowledge', 'library_shelf_NN.md'))).toBe(true)
  })

  it('a bluepriNNt that is not installed refuses the changeset with BLUEPRINT_NOT_INSTALLED and writes nothing', async () => {
    const changeset = await propose()
    const changesBefore = await readdir(join(domain, 'changes'))

    const applied = await applyChange(domain, changeset)

    expect(applied.success).toBe(false)
    const error = applied.errors?.find((e) => e.code === 'BLUEPRINT_NOT_INSTALLED')
    expect(error?.message).toContain('skills-manager.js install')
    expect(error?.message).toContain('shelf')
    expect(existsSync(join(domain, 'specs', 'bluepriNNts', 'shelf'))).toBe(false)
    expect(existsSync(join(domain, 'kNNowledge', 'library_shelf_NN.md'))).toBe(false)
    expect(await readdir(join(domain, 'changes'))).toEqual(changesBefore)
  })

  it('a bluepriNNt the domaiNN already carries is not hydrated again', async () => {
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'shelf'), { recursive: true })
    await writeFile(join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'), SHELF_SPEC)
    carryMetaSpecs(domain, join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'))
    const changeset = await propose()

    const applied = await applyChange(domain, changeset)

    expect(applied.status, JSON.stringify(applied.errors)).toBe('applied')
    expect(applied.hydratedBlueprints).toBeUndefined()
    expect(readLock(join(domain, 'specs', 'bluepriNNts')).blueprints.shelf).toBeUndefined()
  })
})
