import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  hydrateBlueprint,
  UninstalledBlueprintError,
  BlueprintHydrationRefusedError,
} from '../src/tools/spec.js'
import { digestTree, readLock } from '@cognnitive/nn-core/engine/blueprint-lock'

// Contract: openspec/changes/self-contained-domain/specs/blueprint-resolution/spec.md,
// "Hydration Writes The Flat Layout And A Lock Entry". The fork/publish scenarios run the
// skills-manager's own JS against the domaiNN the engine hydrated.
const require = createRequire(import.meta.url)
const provenance = require('../../../../scripts/lib/blueprint-provenance.js') as {
  recordProvenance: (dir: string, name: string, entry: Record<string, unknown>) => unknown
  digestTree: (dir: string) => Record<string, string>
}
const { forkBlueprint, generateBlueprint } =
  require('../../../../scripts/lib/blueprint-publish.js') as {
    forkBlueprint: (o: Record<string, unknown>) => { ok: boolean; code?: string; path?: string }
    generateBlueprint: (o: Record<string, unknown>) => Promise<{ ok: boolean; code?: string }>
  }

const COMMIT = 'c'.repeat(40)
const URL_BASE = 'https://raw.githubusercontent.com/o/r/main/bluepriNNts/fixturebp'

const specOf = (version: string): string =>
  ['---', 'spec_version: "V_0-5-0"', 'level: 2', `blueprint_version: "${version}"`, '---', ''].join(
    '\n',
  )

describe('hydrate_blueprint writes the flat layout and a domaiNN lock entry', () => {
  let scratch: string
  let domain: string
  let globalDir: string
  let skillsDir: string
  let previousGlobal: string | undefined
  const blueprintsDir = () => join(domain, 'specs', 'bluepriNNts')
  const hydrated = () => join(blueprintsDir(), 'fixturebp')
  const lockBytes = () => readFile(join(blueprintsDir(), '.blueprint-lock.json'), 'utf-8')

  /** Installs `fixturebp` at `version` in the global store, as the skills-manager does. */
  async function install(version: string, opts: { lock?: boolean; extra?: string } = {}) {
    const pkg = join(globalDir, 'fixturebp')
    await rm(pkg, { recursive: true, force: true })
    await mkdir(join(pkg, 'skills', 'nn-fixture'), { recursive: true })
    await writeFile(join(pkg, 'spec_NN.md'), specOf(version))
    await writeFile(
      join(pkg, 'blueprint.json'),
      JSON.stringify({
        name: 'fixturebp',
        version,
        format_version: '1',
        distribution_url: URL_BASE,
      }),
    )
    await writeFile(join(pkg, 'skills', 'nn-fixture', 'SKILL.md'), `# ${version}\n`)
    if (opts.extra) await writeFile(join(pkg, opts.extra), 'only in this version\n')
    if (opts.lock !== false) {
      provenance.recordProvenance(globalDir, 'fixturebp', {
        version,
        tag: `fixturebp-${version}`,
        commit: COMMIT,
        distribution_url: URL_BASE,
        digests: provenance.digestTree(pkg),
        source: 'channel',
        archive_digest: 'D1D2',
      })
    }
  }

  const hydrate = () => hydrateBlueprint(domain, 'fixturebp', { globalDir, skillsDir })

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-hydrate-lock-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    skillsDir = join(scratch, 'skills')
    await mkdir(blueprintsDir(), { recursive: true })
    await writeFile(join(domain, 'domaiNN_NN.md'), '---\nlevel: 3\n---\n')
    await mkdir(skillsDir, { recursive: true })
    previousGlobal = process.env.INNFO_GLOBAL_DIR
    process.env.INNFO_GLOBAL_DIR = globalDir
  })

  afterEach(async () => {
    if (previousGlobal === undefined) delete process.env.INNFO_GLOBAL_DIR
    else process.env.INNFO_GLOBAL_DIR = previousGlobal
    await rm(scratch, { recursive: true, force: true })
  })

  it('copies the package flat, with spec_NN.md at the top and no version folder', async () => {
    await install('V_1-2-0')
    const res = await hydrate()
    expect(res.success).toBe(true)
    expect(res.targetPath).toBe(hydrated())
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_1-2-0'))
    expect(existsSync(join(hydrated(), 'skills', 'nn-fixture', 'SKILL.md'))).toBe(true)
    const names = await readdir(hydrated())
    expect(names.some((n) => /^V_/.test(n))).toBe(false)
    expect(names.some((n) => /_V_.*_NN\.md$/.test(n))).toBe(false)
  })

  // Contract: "Domain Resolution Reads Only The DomaiNN" — the ancestor specs live under
  // `specs/`, so hydration writes the meta-spec chain the bluepriNNt pins.
  const pinTo = async (parent: string) =>
    writeFile(
      join(globalDir, 'fixturebp', 'spec_NN.md'),
      specOf('V_1-2-0').replace(
        'level: 2\n',
        `level: 2\nparent_spec:\n  name: "${parent}"\n  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/${parent}_NN.md"\n`,
      ),
    )

  it('writes the meta-spec chain the bluepriNNt pins into specs/', async () => {
    await install('V_1-2-0')
    await pinTo('iNNfo_V_0-6-0')
    await hydrate()
    const specs = join(domain, 'specs')
    expect(await readFile(join(specs, 'iNNfo_V_0-6-0_NN.md'), 'utf-8')).toMatch(
      /^---\n[\s\S]*level: 1/,
    )
    expect(await readFile(join(specs, 'defiNNition_V_0-1-0_NN.md'), 'utf-8')).toMatch(
      /^---\n[\s\S]*level: 0/,
    )
  })

  it('keeps an ancestor spec the domaiNN already carries', async () => {
    await install('V_1-2-0')
    await pinTo('iNNfo_V_0-6-0')
    await writeFile(join(domain, 'specs', 'iNNfo_V_0-6-0_NN.md'), '---\nlevel: 1\n---\nmine\n')
    await hydrate()
    expect(await readFile(join(domain, 'specs', 'iNNfo_V_0-6-0_NN.md'), 'utf-8')).toBe(
      '---\nlevel: 1\n---\nmine\n',
    )
  })

  it('refuses with ANCESTOR_NOT_AVAILABLE, writing nothing, when the pinned meta-spec is unknown', async () => {
    await install('V_1-2-0')
    await pinTo('iNNfo_V_9-9-9')
    const err = await hydrate().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BlueprintHydrationRefusedError)
    expect((err as BlueprintHydrationRefusedError).code).toBe('ANCESTOR_NOT_AVAILABLE')
    expect((err as Error).message).toContain('iNNfo_V_9-9-9')
    expect(await readdir(blueprintsDir())).toEqual([])
  })

  it('records the installed unit in the domaiNN lock, digests from the copied tree', async () => {
    await install('V_1-2-0')
    await hydrate()
    const lock = readLock(blueprintsDir())
    expect(lock.ok).toBe(true)
    expect(lock.blueprints.fixturebp).toEqual({
      version: 'V_1-2-0',
      tag: 'fixturebp-V_1-2-0',
      commit: COMMIT,
      distribution_url: URL_BASE,
      digests: digestTree(hydrated()),
      source: 'channel',
      archive_digest: 'd1d2',
    })
  })

  it('records what is known, with a null commit, when the global store has no lock entry', async () => {
    await install('V_1-2-0', { lock: false })
    await hydrate()
    const entry = readLock(blueprintsDir()).blueprints.fixturebp
    expect(entry).toEqual({
      version: 'V_1-2-0',
      tag: null,
      commit: null,
      distribution_url: URL_BASE,
      digests: digestTree(hydrated()),
    })
  })

  it('changes nothing when the domaiNN already carries an identical installed version', async () => {
    await install('V_1-2-0')
    await hydrate()
    const before = await lockBytes()
    const spec = await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')

    const res = await hydrate()
    expect(res.success).toBe(true)
    expect(await lockBytes()).toBe(before)
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe(spec)
  })

  // Issue #1490: the version is unchanged, the package is not. The lock must follow the
  // refreshed bytes, or it would keep describing the stale copy as fresh.
  it('refreshes and re-records a same-version package whose assets changed', async () => {
    await install('V_1-2-0')
    await hydrate()
    const before = await lockBytes()
    await writeFile(join(globalDir, 'fixturebp', 'skills', 'nn-fixture', 'SKILL.md'), 'changed')

    const res = await hydrate()
    expect(res.success).toBe(true)
    expect(res.version).toBe('V_1-2-0')
    expect(await readFile(join(hydrated(), 'skills', 'nn-fixture', 'SKILL.md'), 'utf-8')).toBe(
      'changed',
    )
    expect(await lockBytes()).not.toBe(before)
    expect(readLock(blueprintsDir()).blueprints.fixturebp?.digests).toEqual(digestTree(hydrated()))
  })

  it('never downgrades: an older installed version leaves the carried copy and entry untouched', async () => {
    await install('V_1-3-0')
    await hydrate()
    const before = await lockBytes()
    await install('V_1-2-0')

    const res = await hydrate()
    expect(res.success).toBe(true)
    expect(res.version).toBe('V_1-3-0')
    expect(await lockBytes()).toBe(before)
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_1-3-0'))
  })

  it('replaces the folder and the lock entry when a newer version is installed', async () => {
    await install('V_1-2-0', { extra: 'old-only.md' })
    await hydrate()
    await install('V_1-3-0')

    const res = await hydrate()
    expect(res.targetPath).toBe(hydrated())
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe(specOf('V_1-3-0'))
    expect(existsSync(join(hydrated(), 'old-only.md'))).toBe(false)
    const entry = readLock(blueprintsDir()).blueprints.fixturebp
    expect(entry.version).toBe('V_1-3-0')
    expect(entry.digests).toEqual(digestTree(hydrated()))
    expect((await readdir(blueprintsDir())).filter((n) => n.startsWith('.'))).toEqual([
      '.blueprint-lock.json',
    ])
  })

  it('refuses a newer version over a modified copy and names spec_NN.md as changed', async () => {
    await install('V_1-2-0')
    await hydrate()
    await writeFile(join(hydrated(), 'spec_NN.md'), 'hand edit')
    const before = await lockBytes()
    await install('V_1-3-0')

    const err = await hydrate().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BlueprintHydrationRefusedError)
    const refused = err as BlueprintHydrationRefusedError
    expect(refused.code).toBe('BLUEPRINT_LOCALLY_MODIFIED')
    expect(refused.changed).toEqual(['spec_NN.md (modified)'])
    expect(refused.message).toContain('spec_NN.md')
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe('hand edit')
    expect(await lockBytes()).toBe(before)
  })

  // Issue #52 migration: a lock written by the older filter digests the `samples/` it
  // copied. Those files are what the new filter no longer carries, so they read as
  // "(missing)" and would refuse the hydration forever. The only differing paths being
  // under the excluded folder, the entry is migrated instead of the domaiNN being blocked.
  it('migrates a lock whose only extra digests are the samples/ the filter now excludes', async () => {
    await install('V_1-2-0')
    await hydrate()
    // An older hydrate: the folder carried samples/ and the lock named them. The digest is
    // written literally, because today's `digestTree` already refuses to record one.
    await mkdir(join(hydrated(), 'samples'), { recursive: true })
    await writeFile(join(hydrated(), 'samples', 'Ghostbusters_fixturebp_NN.md'), '# retired\n')
    const stale = readLock(blueprintsDir()).blueprints.fixturebp
    provenance.recordProvenance(blueprintsDir(), 'fixturebp', {
      version: 'V_1-2-0',
      tag: stale.tag,
      commit: stale.commit,
      distribution_url: URL_BASE,
      digests: {
        ...stale.digests,
        'samples/Ghostbusters_fixturebp_NN.md': createHash('sha256')
          .update('# retired\n')
          .digest('hex'),
      },
    })
    expect(Object.keys(readLock(blueprintsDir()).blueprints.fixturebp.digests)).toContain(
      'samples/Ghostbusters_fixturebp_NN.md',
    )

    await install('V_1-3-0')
    const res = await hydrate()
    expect(res.success).toBe(true)
    expect(res.version).toBe('V_1-3-0')
    expect(existsSync(join(hydrated(), 'samples'))).toBe(false)
    const digests = readLock(blueprintsDir()).blueprints.fixturebp.digests
    expect(Object.keys(digests).some((p) => p.startsWith('samples/'))).toBe(false)
    expect(digests).toEqual(digestTree(hydrated()))
  })

  it('still refuses when a sample is not the only thing that differs', async () => {
    await install('V_1-2-0')
    await hydrate()
    await mkdir(join(hydrated(), 'samples'), { recursive: true })
    await writeFile(join(hydrated(), 'samples', 'Ghostbusters_fixturebp_NN.md'), '# retired\n')
    await writeFile(join(hydrated(), 'spec_NN.md'), 'hand edit')
    const before = await lockBytes()

    await install('V_1-3-0')
    const err = await hydrate().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BlueprintHydrationRefusedError)
    expect((err as BlueprintHydrationRefusedError).code).toBe('BLUEPRINT_LOCALLY_MODIFIED')
    expect((err as BlueprintHydrationRefusedError).changed).toEqual(['spec_NN.md (modified)'])
    expect(await lockBytes()).toBe(before)
  })

  it('refuses with NOT_INSTALLED_COPY over an owned folder (no lock entry)', async () => {
    await install('V_1-2-0')
    await mkdir(hydrated(), { recursive: true })
    await writeFile(join(hydrated(), 'spec_NN.md'), 'authored')

    const err = await hydrate().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BlueprintHydrationRefusedError)
    expect((err as BlueprintHydrationRefusedError).code).toBe('NOT_INSTALLED_COPY')
    expect(await readFile(join(hydrated(), 'spec_NN.md'), 'utf-8')).toBe('authored')
    expect(existsSync(join(blueprintsDir(), '.blueprint-lock.json'))).toBe(false)
  })

  it('refuses an uninstalled bluepriNNt with BLUEPRINT_NOT_INSTALLED and the install command', async () => {
    const err = await hydrate().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(UninstalledBlueprintError)
    const uninstalled = err as UninstalledBlueprintError
    expect(uninstalled.code).toBe('BLUEPRINT_NOT_INSTALLED')
    expect(uninstalled.installCommand).toMatch(/skills-manager\.js install --blueprint fixturebp$/)
    expect(await readdir(blueprintsDir())).toEqual([])
  })

  it('scenario: hydrate then fork — the fork is owned and the hydrated copy keeps its entry', async () => {
    await install('V_1-2-0')
    await hydrate()
    const fork = forkBlueprint({ from: 'fixturebp', as: 'myfork', domain })
    expect(fork.ok).toBe(true)
    const lock = readLock(blueprintsDir())
    expect(lock.blueprints.myfork).toBeUndefined()
    expect(lock.blueprints.fixturebp?.version).toBe('V_1-2-0')
    expect(existsSync(join(blueprintsDir(), 'myfork', 'spec_NN.md'))).toBe(true)
  })

  it('scenario: generating a hydrated copy is refused with NOT_OWNED', async () => {
    await install('V_1-2-0')
    await hydrate()
    const res = await generateBlueprint({
      name: 'fixturebp',
      domain,
      out: join(scratch, 'out'),
      mcpBundle: join(scratch, 'no-bundle.js'),
      quiet: true,
    })
    expect(res.ok).toBe(false)
    expect(res.code).toBe('NOT_OWNED')
  })
})
