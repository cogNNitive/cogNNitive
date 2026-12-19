import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, writeFile, readdir } from 'node:fs/promises'
import { resolveParentChainNode } from './resolver-node'
import {
  BlueprintNotHydratedError,
  AncestorSpecNotCarriedError,
  SpecResolutionError,
} from '@cognnitive/nn-core'
import { rmWithRetry } from '../../test/helpers/fs-retry'

const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-resolver')
const specsDir = join(rootDir, 'specs')

describe('NodeSpecResolver', () => {
  const origGlobal = process.env.INNFO_GLOBAL_DIR
  const origSkills = process.env.INNFO_SKILLS_DIR
  const origCache = process.env.INNFO_CACHE_DIR

  beforeEach(async () => {
    process.env.INNFO_GLOBAL_DIR = join(rootDir, 'isolated-global')
    process.env.INNFO_SKILLS_DIR = join(rootDir, 'isolated-skills')
    // Hermetic temp cache: the OS temp dir is shared across test files, so
    // every fetch-and-save in this file lands in an isolated dir instead.
    process.env.INNFO_CACHE_DIR = join(rootDir, 'isolated-cache')
    // Reset/clean temp directory
    await rmWithRetry(rootDir)
    await mkdir(specsDir, { recursive: true })
    vi.restoreAllMocks()
  })

  afterEach(async () => {
    if (origGlobal !== undefined) process.env.INNFO_GLOBAL_DIR = origGlobal
    else delete process.env.INNFO_GLOBAL_DIR
    if (origSkills !== undefined) process.env.INNFO_SKILLS_DIR = origSkills
    else delete process.env.INNFO_SKILLS_DIR
    if (origCache !== undefined) process.env.INNFO_CACHE_DIR = origCache
    else delete process.env.INNFO_CACHE_DIR
    await rmWithRetry(rootDir)
  })

  it('R-LSR-01: resolves spec from local specs/ directory recursively', async () => {
    // Setup nested spec file: specs/domain-a/business_V_0-1-1_NN.md
    const subDir = join(specsDir, 'domain-a')
    await mkdir(subDir, { recursive: true })
    const localSpecPath = join(subDir, 'business_V_0-1-1_NN.md')
    const specContent = [
      '---',
      'spec_version: "V_0-1-1"',
      'level: 2',
      'title: "Local Business Spec"',
      '---',
      'Local Content',
    ].join('\n')
    await writeFile(localSpecPath, specContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const result = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-1-1_NN.md',
      'business_V_0-1-1',
    )

    // Verify it read from the local file and didn't fetch
    expect(fetchSpy).not.toHaveBeenCalled()
    const doc = result.specs.get('business_V_0-1-1')
    expect(doc).toBeDefined()
    expect(doc?.rawContent).toBe(specContent)
    expect(doc?.frontmatter.title).toBe('Local Business Spec')
  })

  it('R-LSR-01: matches unversioned local spec filename via frontmatter spec_version', async () => {
    // Setup unversioned spec file: specs/latest/level2/business_NN.md
    const subDir = join(specsDir, 'latest', 'level2')
    await mkdir(subDir, { recursive: true })
    const localSpecPath = join(subDir, 'business_NN.md')
    const specContent = [
      '---',
      'spec_version: "V_0-1-1"',
      'level: 2',
      'title: "Unversioned File But Correct Version"',
      '---',
      'Unversioned Content',
    ].join('\n')
    await writeFile(localSpecPath, specContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const result = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-1-1_NN.md',
      'business_V_0-1-1',
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    const doc = result.specs.get('business_V_0-1-1')
    expect(doc).toBeDefined()
    expect(doc?.rawContent).toBe(specContent)
  })

  it('R-LSR-01: a local file of another version is not used, and nothing is fetched', async () => {
    // specs/business_V_0-1-0_NN.md is carried, but V_0-1-1 is requested.
    await writeFile(
      join(specsDir, 'business_V_0-1-0_NN.md'),
      ['---', 'spec_version: "V_0-1-0"', 'level: 2', '---'].join('\n'),
      'utf-8',
    )
    const fetchSpy = vi.spyOn(global, 'fetch')

    const error = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-1-1_NN.md',
      'business_V_0-1-1',
    ).then(
      () => null,
      (e) => e,
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(error).toBeInstanceOf(BlueprintNotHydratedError)
    expect(error.code).toBe('BLUEPRINT_NOT_HYDRATED')
    expect(error.message).toContain('hydrate_blueprint')
  })

  it('R-LSR-02: a parent_spec URL only names the spec: it is never fetched or saved', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve('---\nspec_version: "V_0-2-0"\nlevel: 1\n---'),
      } as Response),
    )

    await expect(
      resolveParentChainNode(rootDir, 'https://example.com/iNNfo_V_0-2-0_NN.md', 'iNNfo_V_0-2-0', {
        cacheDir: specsDir,
      }),
    ).rejects.toMatchObject({ code: 'BLUEPRINT_NOT_HYDRATED' })

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(await readdir(specsDir)).toEqual([])
  })

  it('R-LSR-02: loads from specs/ on subsequent requests without network fetch', async () => {
    const localContent = [
      '---',
      'spec_version: "V_0-2-0"',
      'level: 1',
      'title: "Local Spec"',
      '---',
    ].join('\n')
    await writeFile(join(specsDir, 'iNNfo_V_0-2-0_NN.md'), localContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const result = await resolveParentChainNode(
      rootDir,
      'https://example.com/iNNfo_V_0-2-0_NN.md',
      'iNNfo_V_0-2-0',
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    const doc = result.specs.get('iNNfo_V_0-2-0')
    expect(doc?.frontmatter.title).toBe('Local Spec')
  })

  it('R-LSR-03: versioned request reuses the canonical local file without fetching', async () => {
    const localContent = [
      '---',
      'spec_version: "V_0-3-0"',
      'level: 2',
      'title: "Business Latest"',
      '---',
      'Canonical Content',
    ].join('\n')
    await writeFile(join(specsDir, 'business_V_0-3-0_NN.md'), localContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const result = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-3-0_NN.md',
      'business_V_0-3-0',
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.specs.get('business_V_0-3-0')?.frontmatter.title).toBe('Business Latest')
  })

  it('R-LSR-03: legacy unversioned local file resolves for versioned and unversioned requests', async () => {
    const legacyContent = [
      '---',
      'spec_version: "V_0-3-0"',
      'level: 2',
      'title: "Legacy File"',
      '---',
      'Legacy Content',
    ].join('\n')
    await writeFile(join(specsDir, 'business_NN.md'), legacyContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const versioned = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-3-0_NN.md',
      'business_V_0-3-0',
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(versioned.specs.get('business_V_0-3-0')?.frontmatter.title).toBe('Legacy File')

    fetchSpy.mockClear()
    const unversioned = await resolveParentChainNode(
      rootDir,
      'https://example.com/specs/latest/level2/business/business_NN.md',
      'business',
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(unversioned.specs.get('business')?.frontmatter.title).toBe('Legacy File')
  })

  it('R-LSR-03: unversioned local request prefers the highest matching version', async () => {
    await writeFile(
      join(specsDir, 'business_V_0-2-1_NN.md'),
      ['---', 'spec_version: "V_0-2-1"', 'level: 2', 'title: "Old"', '---'].join('\n'),
      'utf-8',
    )
    await writeFile(
      join(specsDir, 'business_V_0-3-0_NN.md'),
      ['---', 'spec_version: "V_0-3-0"', 'level: 2', 'title: "New"', '---'].join('\n'),
      'utf-8',
    )

    const fetchSpy = vi.spyOn(global, 'fetch')

    const result = await resolveParentChainNode(
      rootDir,
      'https://example.com/specs/latest/level2/business/business_NN.md',
      'business',
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.specs.get('business')?.frontmatter.title).toBe('New')
  })

  it('R-LSR-04: throws BLUEPRINT_NOT_HYDRATED naming the spec and the hydrate_blueprint call', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))

    const error = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_9-9-9_NN.md',
      'business_V_9-9-9',
    ).then(
      () => null,
      (e) => e,
    )

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(error).toBeInstanceOf(SpecResolutionError)
    expect(error.code).toBe('BLUEPRINT_NOT_HYDRATED')
    expect(error.message).toMatch(/^BLUEPRINT_NOT_HYDRATED:/)
    expect(error.message).toContain('bluepriNNt "business"')
    expect(error.message).toContain('hydrate_blueprint')
    expect(error.message).toContain('"blueprint_name": "business"')
  })

  // #1525: a domaiNN built from a domain bluepriNNt package carries that package at
  // `specs/bluepriNNts/<name>/`, but not necessarily the meta-spec the package pins. The
  // package is extracted first, so the resolve failure is the *parent spec*, and the old
  // message blamed the package: it told the reader to hydrate a bluepriNNt the domaiNN
  // already carries, which answers BLUEPRINT_NOT_INSTALLED and never clears the error.
  it('#1525: a carried package whose parent spec is absent is a distinct, non-hydration failure', async () => {
    await mkdir(join(specsDir, 'iNNfo_V_0-9-0_NN.md'), { recursive: true })
    await writeFile(
      join(specsDir, 'iNNfo_V_0-9-0_NN.md', 'spec_NN.md'),
      ['---', 'spec_version: "V_0-9-0"', 'level: 1', 'title: "iNNfo"', '---', ''].join('\n'),
      'utf-8',
    )
    await mkdir(join(specsDir, 'bluepriNNts', 'Tutorias'), { recursive: true })
    await writeFile(
      join(specsDir, 'bluepriNNts', 'Tutorias', 'spec_NN.md'),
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
      ].join('\n'),
      'utf-8',
    )

    const error = await resolveParentChainNode(
      rootDir,
      'https://example.com/Tutorias_NN.md',
      'Tutorias',
    ).then(
      () => null,
      (e) => e,
    )

    // Distinct code: the remedy is not hydration, so it must not answer BLUEPRINT_NOT_HYDRATED.
    expect(error.code).toBe('ANCESTOR_SPEC_NOT_CARRIED')
    expect(error.missing).toBe('iNNfo_V_0-7-0')
    expect(error.blueprint).toBe('Tutorias')
    // It must not tell the reader to hydrate the package the domaiNN already carries.
    expect(error.message).not.toContain('hydrate_blueprint { "blueprint_name": "Tutorias" }')
    // It must name the spec to bring in, and the meta-specs the domaiNN does carry.
    expect(error.message).toContain('iNNfo_V_0-7-0')
    expect(error.message).toMatch(/iNNfo_V_0-9-0/)
  })

  it('fails loud (throws) on unparseable frontmatter, regardless of where the content came from', async () => {
    const corruptContent = 'this file has no YAML frontmatter block at all, just prose.'
    await writeFile(join(specsDir, 'business_V_0-7-0_NN.md'), corruptContent, 'utf-8')

    const fetchSpy = vi.spyOn(global, 'fetch')

    const error = await resolveParentChainNode(
      rootDir,
      'https://example.com/business_V_0-7-0_NN.md',
      'business_V_0-7-0',
    ).then(
      () => null,
      (e) => e,
    )

    // specs/ is trusted content, not a fungible cache — a corrupt local file
    // is a hard error, not a silent empty-parent leaf and not a fallthrough
    // to network.
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toContain('Unparseable frontmatter')
    expect(error.message).toContain('business_V_0-7-0')
  })

  describe('4-Tier Package Resolver & Immutability (Batch 3)', () => {
    it('resolves Tier 1 workspace flat package first, and never reads a versioned folder', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const pkgDir = join(specsDir, 'bluepriNNts', 'business')
      await mkdir(join(pkgDir, 'V_0-9-0'), { recursive: true })
      await writeFile(join(pkgDir, 'spec_NN.md'), '---\nspec_version: "V_0-2-0"\nlevel: 2\n---')
      await writeFile(
        join(pkgDir, 'V_0-9-0', 'spec_NN.md'),
        '---\nspec_version: "V_0-9-0"\nlevel: 2\n---',
      )

      const res = await resolveBlueprintPackage(rootDir, 'business_V_0-2-0')
      expect(res).not.toBeNull()
      expect(res?.tier).toBe('workspace-package')
      expect(res?.isPackageDir).toBe(true)
      expect(res?.specFilePath).toBe(join(pkgDir, 'spec_NN.md'))

      // Only a versioned folder: a domaiNN carries one version, so nothing is read.
      await rmWithRetry(join(pkgDir, 'spec_NN.md'))
      expect(await resolveBlueprintPackage(rootDir, 'business_V_0-9-0')).toBeNull()
      expect(await resolveBlueprintPackage(rootDir, 'business')).toBeNull()
    })

    it('falls back to Tier 2 workspace flat spec when workspace package dir is missing', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      await writeFile(
        join(specsDir, 'business_V_0-2-0_NN.md'),
        '---\nspec_version: "V_0-2-0"\nlevel: 2\n---',
      )

      const res = await resolveBlueprintPackage(rootDir, 'business_V_0-2-0')
      expect(res).not.toBeNull()
      expect(res?.tier).toBe('workspace-flat')
      expect(res?.isPackageDir).toBe(false)
    })

    it('Tier 3 global store is read only by hydration (workspace: false), never by a domaiNN', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const globalDir = join(rootDir, 'global_agents')
      const globalPkgDir = join(globalDir, 'projects', 'V_0-2-0')
      await mkdir(globalPkgDir, { recursive: true })
      await writeFile(join(globalPkgDir, 'spec_NN.md'), '---\nspec_version: "V_0-2-0"\n---')

      expect(
        await resolveBlueprintPackage(rootDir, 'projects_V_0-2-0', undefined, { globalDir }),
      ).toBeNull()

      const res = await resolveBlueprintPackage(rootDir, 'projects_V_0-2-0', undefined, {
        globalDir,
        workspace: false,
      })
      expect(res).not.toBeNull()
      expect(res?.tier).toBe('global-cache')
      expect(res?.isPackageDir).toBe(true)
    })

    it('Tier 4 installed skill directory is read only by hydration (workspace: false)', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const skillsDir = join(rootDir, 'skills')
      const skillPkgDir = join(skillsDir, 'nn-innfo', 'bluepriNNts', 'custom', 'V_0-1-0')
      await mkdir(skillPkgDir, { recursive: true })
      await writeFile(join(skillPkgDir, 'spec_NN.md'), '---\nspec_version: "V_0-1-0"\n---')

      expect(
        await resolveBlueprintPackage(rootDir, 'custom_V_0-1-0', undefined, { skillsDir }),
      ).toBeNull()

      const res = await resolveBlueprintPackage(rootDir, 'custom_V_0-1-0', undefined, {
        skillsDir,
        workspace: false,
      })
      expect(res).not.toBeNull()
      expect(res?.tier).toBe('installed-skill')
    })

    it('Tier 3 resolves a flat installed bluepriNNt (<name>/spec_NN.md) by name', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const globalDir = join(rootDir, 'global_agents')
      const flatDir = join(globalDir, 'book')
      await mkdir(join(flatDir, 'skills', 'nn-testlab'), { recursive: true })
      await writeFile(join(flatDir, 'spec_NN.md'), '---\nspec_version: "V_0-3-0"\n---')
      await writeFile(join(flatDir, 'skills', 'nn-testlab', 'SKILL.md'), '# Skill')

      const res = await resolveBlueprintPackage(rootDir, 'book', undefined, {
        globalDir,
        workspace: false,
      })
      expect(res).not.toBeNull()
      expect(res?.tier).toBe('global-cache')
      expect(res?.isPackageDir).toBe(true)
      expect(res?.packagePath).toBe(flatDir)
      expect(res?.specFilePath).toBe(join(flatDir, 'spec_NN.md'))
      expect(existsSync(join(res!.packagePath, 'skills', 'nn-testlab', 'SKILL.md'))).toBe(true)
    })

    it('Tier 3 flat install honors a requested version only when the frontmatter version matches', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const globalDir = join(rootDir, 'global_agents')
      const flatDir = join(globalDir, 'book')
      await mkdir(flatDir, { recursive: true })
      await writeFile(join(flatDir, 'spec_NN.md'), '---\nspec_version: "V_0-3-0"\n---')

      const hit = await resolveBlueprintPackage(rootDir, 'book_V_0-3-0', undefined, {
        globalDir,
        workspace: false,
      })
      expect(hit?.tier).toBe('global-cache')
      expect(hit?.packagePath).toBe(flatDir)

      const miss = await resolveBlueprintPackage(rootDir, 'book_V_0-9-9', undefined, {
        globalDir,
        workspace: false,
      })
      expect(miss).toBeNull()
    })

    it('Tier 3 flat install matches a requested version against spec_version OR blueprint_version', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const globalDir = join(rootDir, 'global_agents')
      const flatDir = join(globalDir, 'book')
      await mkdir(flatDir, { recursive: true })
      await writeFile(
        join(flatDir, 'spec_NN.md'),
        '---\nspec_version: "V_0-3-0"\nblueprint_version: "V_0-8-0"\n---',
      )

      const byBlueprint = await resolveBlueprintPackage(rootDir, 'book_V_0-8-0', undefined, {
        globalDir,
        workspace: false,
      })
      expect(byBlueprint?.tier).toBe('global-cache')
      expect(byBlueprint?.packagePath).toBe(flatDir)
      expect(byBlueprint?.version).toBe('0.8.0')

      const bySpec = await resolveBlueprintPackage(rootDir, 'book_V_0-3-0', undefined, {
        globalDir,
        workspace: false,
      })
      expect(bySpec?.packagePath).toBe(flatDir)

      expect(
        await resolveBlueprintPackage(rootDir, 'book_V_0-9-9', undefined, {
          globalDir,
          workspace: false,
        }),
      ).toBeNull()
    })

    it('markdown scans ignore node_modules and dot directories', async () => {
      const { resolveBlueprintPackage } = await import('./resolver-node')
      const vendored = join(specsDir, 'skills', 'x', 'node_modules', 'dep')
      const hidden = join(specsDir, '.cache')
      await mkdir(vendored, { recursive: true })
      await mkdir(hidden, { recursive: true })
      await writeFile(join(vendored, 'ghost_V_0-1-0_NN.md'), '---\nspec_version: "V_0-1-0"\n---')
      await writeFile(join(hidden, 'ghost_V_0-1-0_NN.md'), '---\nspec_version: "V_0-1-0"\n---')

      expect(await resolveBlueprintPackage(rootDir, 'ghost')).toBeNull()
    })

    it('W-01: buildIncludeContentMap normalizes case lookup for frontmatter includes', async () => {
      const { buildIncludeContentMap } = await import('./resolver-node')

      await writeFile(
        join(specsDir, 'security_V_1-0-0_NN.md'),
        '---\nspec_version: "V_1-0-0"\nlevel: 2\ntitle: "Security"\n---\n',
        'utf-8',
      )

      const map = await buildIncludeContentMap(rootDir, [{ name: 'Security_V_1-0-0', url: '' }])

      // Must be retrievable by original name AND lowercase normalized key (Fix W-01)
      expect(map.get('Security_V_1-0-0')).toBeDefined()
      expect(map.get('security_v_1-0-0')).toBeDefined()
    })
  })

  describe('Freshness check (D2, opt-in)', () => {
    const remoteUrl = 'https://example.com/business_V_0-1-1_NN.md'
    const localContent = [
      '---',
      'spec_version: "V_0-1-1"',
      'level: 2',
      'title: "Local Business Spec"',
      '---',
      'Local Content',
    ].join('\n')

    it('checkFreshness never fetches the parent_spec URL: freshness stays empty', async () => {
      await writeFile(join(specsDir, 'business_V_0-1-1_NN.md'), localContent, 'utf-8')
      const fetchSpy = vi.spyOn(global, 'fetch')

      const result = await resolveParentChainNode(rootDir, remoteUrl, 'business_V_0-1-1', {
        checkFreshness: true,
      })

      expect(fetchSpy).not.toHaveBeenCalled()
      expect(result.freshness?.size ?? 0).toBe(0)
      expect(result.specs.get('business_V_0-1-1')?.frontmatter.title).toBe('Local Business Spec')
    })
  })
})

describe('a missing relative ancestor', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not fall back to the canonical registry when a relative ancestor is missing on disk', async () => {
    // Measured 2026-12-01: a Level-1 stub whose parent_spec.url is the relative
    // `specs/defiNNe_V_0-1-0_NN.md` used to be completed from the registry embedded in the
    // package. A domaiNN resolves only what it carries, so the missing ancestor is named.
    const base = await mkdtemp(join(tmpdir(), 'nn-resolver-ancestor-'))
    const domain = join(base, 'domain')
    await mkdir(join(domain, 'specs'), { recursive: true })
    await writeFile(
      join(domain, 'specs', 'iNNfo_V_0-7-0_NN.md'),
      '---\nspec_version: "V_0-7-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNe_V_0-1-0"\n  url: "specs/defiNNe_V_0-1-0_NN.md"\n---\n',
    )
    const fetchSpy = vi.spyOn(global, 'fetch')
    try {
      const error = await resolveParentChainNode(
        domain,
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-7-0_NN.md',
        'iNNfo_V_0-7-0',
        { globalDir: join(base, 'global'), skillsDir: join(base, 'skills') },
      ).then(
        () => null,
        (e) => e,
      )

      expect(fetchSpy).not.toHaveBeenCalled()
      // #1525: iNNfo_V_0-7-0 IS carried; its ancestor defiNNe_V_0-1-0 is not. Hydration is
      // not the remedy, and the old assertion here (`hydrate_blueprint`) demanded a call
      // that cannot clear it.
      expect(error).toBeInstanceOf(AncestorSpecNotCarriedError)
      expect(error.code).toBe('ANCESTOR_SPEC_NOT_CARRIED')
      expect(error.message).toContain('defiNNe_V_0-1-0')
      expect(error.message).not.toContain('hydrate_blueprint { "blueprint_name": "iNNfo" }')
    } finally {
      await rmWithRetry(base)
    }
  })
})
