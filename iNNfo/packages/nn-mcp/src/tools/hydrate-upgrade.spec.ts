import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hydrateBlueprint, BlueprintHydrationShadowedError } from './spec'

/**
 * Hydrating a domain that already carries an older copy must upgrade it from the
 * INSTALLED package. Resolving the workspace tier read the stale copy back and
 * reported success, so an existing domain could never be upgraded.
 */

const specOf = (version: string): string =>
  [
    '---',
    'spec_version: "V_0-5-0"',
    'level: 2',
    `blueprint_version: "${version}"`,
    'title: "coNNtent"',
    '---',
    '',
    '# NN Concept Definition',
    '',
    '## NN Concept Definition: Series',
    'type:: list',
    'storage:: distributed',
    'placement:: series/{slug}/',
    '',
  ].join('\n')

describe('hydrate_blueprint upgrades an existing domain from the installed package', () => {
  let scratch: string
  let domain: string
  let globalDir: string
  let skillsDir: string

  const domainPkg = (version: string) => join(domain, 'specs', 'bluepriNNts', 'conntent', version)
  const installedPkg = (version: string) => join(globalDir, 'conntent', version)

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-hydrate-upgrade-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    skillsDir = join(scratch, 'skills')
    await mkdir(join(domain, 'specs', 'bluepriNNts'), { recursive: true })
    await mkdir(skillsDir, { recursive: true })
    // The installed package this machine has: the newer version.
    await mkdir(installedPkg('V_0-35-1'), { recursive: true })
    await writeFile(join(installedPkg('V_0-35-1'), 'spec_NN.md'), specOf('V_0-35-1'))
  })

  afterEach(async () => {
    await rm(scratch, { recursive: true, force: true })
  })

  it('hydrates the installed version, not the domain copy it already carries', async () => {
    // The domain carries the older version in a version directory.
    await mkdir(domainPkg('V_0-35-0'), { recursive: true })
    await writeFile(join(domainPkg('V_0-35-0'), 'spec_NN.md'), specOf('V_0-35-0'))

    const res = await hydrateBlueprint(domain, 'conntent', { globalDir, skillsDir })

    expect(res.source).toBe('global')
    expect(res.targetPath).toBe(domainPkg('V_0-35-1'))
    expect(existsSync(join(domainPkg('V_0-35-1'), 'spec_NN.md'))).toBe(true)
    // The older copy is write-once: hydration adds the new version beside it.
    expect(await readFile(join(domainPkg('V_0-35-0'), 'spec_NN.md'), 'utf-8')).toBe(
      specOf('V_0-35-0'),
    )
  })

  it('refuses loudly when the domain’s unversioned copy would shadow the installed version', async () => {
    // A flat package (spec_NN.md directly in specs/bluepriNNts/<name>/) outranks
    // every version directory, so hydrating the newer version would change nothing
    // the engine reads. Refuse instead of reporting a version that is not in force.
    const flatDir = join(domain, 'specs', 'bluepriNNts', 'conntent')
    await mkdir(flatDir, { recursive: true })
    await writeFile(join(flatDir, 'spec_NN.md'), specOf('V_0-35-0'))

    const err = await hydrateBlueprint(domain, 'conntent', { globalDir, skillsDir }).catch(
      (e: unknown) => e,
    )

    expect(err).toBeInstanceOf(BlueprintHydrationShadowedError)
    const shadowed = err as BlueprintHydrationShadowedError
    expect(shadowed.code).toBe('BLUEPRINT_HYDRATE_SHADOWED')
    expect(shadowed.installedVersion).toBe('V_0-35-1')
    expect(shadowed.domainVersion).toBe('V_0-35-0')
    expect(shadowed.shadowingPath).toBe(join(flatDir, 'spec_NN.md'))
    expect(existsSync(join(flatDir, 'V_0-35-1'))).toBe(false)
    expect(await readFile(join(flatDir, 'spec_NN.md'), 'utf-8')).toBe(specOf('V_0-35-0'))
  })

  it('stays write-once when the domain already carries the installed version', async () => {
    await mkdir(domainPkg('V_0-35-1'), { recursive: true })
    await writeFile(join(domainPkg('V_0-35-1'), 'spec_NN.md'), 'domain copy')

    const res = await hydrateBlueprint(domain, 'conntent', { globalDir, skillsDir })

    expect(res.targetPath).toBe(domainPkg('V_0-35-1'))
    expect(await readFile(join(domainPkg('V_0-35-1'), 'spec_NN.md'), 'utf-8')).toBe('domain copy')
  })
})
