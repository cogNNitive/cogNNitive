import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hydrateBlueprint, BlueprintHydrationRefusedError } from './spec'
import { readLock } from '@cognnitive/nn-core/engine/blueprint-lock'

/**
 * Hydration sources the INSTALLED package (here a store that still keeps version folders)
 * and writes the domaiNN's one flat copy, never a version folder beside it.
 */

const specOf = (version: string): string =>
  [
    '---',
    'spec_version: "V_0-5-0"',
    'level: 2',
    `blueprint_version: "${version}"`,
    'title: "TestLab"',
    '---',
    '',
    '# NN Concept Definition',
    '',
  ].join('\n')

describe('hydrate_blueprint upgrades a domain from the installed package', () => {
  let scratch: string
  let domain: string
  let globalDir: string
  let skillsDir: string

  const blueprintsDir = () => join(domain, 'specs', 'bluepriNNts')
  const flat = () => join(blueprintsDir(), 'testlab')
  const installedPkg = (version: string) => join(globalDir, 'testlab', version)

  async function install(version: string) {
    await rm(join(globalDir, 'testlab'), { recursive: true, force: true })
    await mkdir(installedPkg(version), { recursive: true })
    await writeFile(join(installedPkg(version), 'spec_NN.md'), specOf(version))
  }

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-hydrate-upgrade-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    skillsDir = join(scratch, 'skills')
    await mkdir(blueprintsDir(), { recursive: true })
    await mkdir(skillsDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(scratch, { recursive: true, force: true })
  })

  it('hydrates a versioned store folder into the flat domaiNN folder', async () => {
    await install('V_0-35-1')
    const res = await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })

    expect(res.source).toBe('global')
    expect(res.targetPath).toBe(flat())
    expect(res.version).toBe('V_0-35-1')
    expect(await readFile(join(flat(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_0-35-1'))
    expect((await readdir(flat())).some((n) => /^V_/.test(n))).toBe(false)
    expect(readLock(blueprintsDir()).blueprints.testlab?.version).toBe('V_0-35-1')
  })

  it('upgrades a hydrated copy to the newer installed version', async () => {
    await install('V_0-35-0')
    await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })
    await install('V_0-35-1')

    const res = await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })
    expect(res.targetPath).toBe(flat())
    expect(await readFile(join(flat(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_0-35-1'))
    expect(readLock(blueprintsDir()).blueprints.testlab?.version).toBe('V_0-35-1')
  })

  // Issue #1490: a blueprint published again under the SAME semantic version but a newer
  // console asset must still reach the domaiNN. Version equality is not content equality.
  it('refreshes a same-version package whose assets changed', async () => {
    await install('V_0-35-1')
    await writeFile(join(installedPkg('V_0-35-1'), 'console-view-procedures.js'), 'v1\n')
    await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })
    expect(await readFile(join(flat(), 'console-view-procedures.js'), 'utf-8')).toBe('v1\n')

    // Same version, newer asset: the stale domaiNN copy must be replaced.
    await writeFile(join(installedPkg('V_0-35-1'), 'console-view-procedures.js'), 'v2\n')

    const res = await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })
    expect(res.targetPath).toBe(flat())
    expect(res.version).toBe('V_0-35-1')
    expect(await readFile(join(flat(), 'console-view-procedures.js'), 'utf-8')).toBe('v2\n')
    expect(res.message).not.toMatch(/nothing changed/)
  })

  it('still reports nothing changed when a same-version package is byte-identical', async () => {
    await install('V_0-35-1')
    await writeFile(join(installedPkg('V_0-35-1'), 'console-view-procedures.js'), 'v1\n')
    await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })

    const res = await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir })
    expect(res.message).toMatch(/nothing changed/)
    expect(await readFile(join(flat(), 'console-view-procedures.js'), 'utf-8')).toBe('v1\n')
  })

  it('refuses with NOT_INSTALLED_COPY over a copy the lock does not record', async () => {
    // A copy with no lock entry is owned: hydrating over it would overwrite authored work.
    await install('V_0-35-1')
    await mkdir(flat(), { recursive: true })
    await writeFile(join(flat(), 'spec_NN.md'), specOf('V_0-35-0'))

    const err = await hydrateBlueprint(domain, 'testlab', { globalDir, skillsDir }).catch(
      (e: unknown) => e,
    )

    expect(err).toBeInstanceOf(BlueprintHydrationRefusedError)
    const refused = err as BlueprintHydrationRefusedError
    expect(refused.code).toBe('NOT_INSTALLED_COPY')
    expect(refused.path).toBe(flat())
    expect(existsSync(join(flat(), 'V_0-35-1'))).toBe(false)
    expect(await readFile(join(flat(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_0-35-0'))
  })
})
