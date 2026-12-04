import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  toPublicManifest,
  validatePackageManifest,
  verifyPackageContents,
  type PackageManifest,
} from './packageManifest.js'
import { sha256Hex } from '../writeOnce/fs.js'

/**
 * The package manifest contract (delta `template-package-structure`).
 *
 * Three promises are pinned here: a manifest that predates this feature stays valid, the
 * projection a renderer receives cannot carry `origin`, and content verification refuses to
 * pass when a file was altered, removed or added behind the manifest's back.
 */

let scratch: string

beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), 'nn-package-manifest-'))
})

afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const legacy = { name: 'music-bands', version: 'V_0-1-0', format_version: 'V_0-5-0' }

describe('validatePackageManifest', () => {
  it('accepts the four-field manifest every package already ships', () => {
    const result = validatePackageManifest({
      ...legacy,
      distribution_url: 'https://example.com/iNNfo/specs/bluepriNNts/music-bands',
    })
    expect(result.ok).toBe(true)
  })

  it('accepts mixed-case blueprint names while rejecting path traversal or spaces', () => {
    for (const name of ['TestLab', 'domaiNN', 'ShelfNN', 'Design-Presets']) {
      const ok = validatePackageManifest({ ...legacy, name })
      expect(ok.ok, name).toBe(true)
    }
    for (const bad of ['../escape', 'has space', '-leading-dash', 'a/b']) {
      const badRes = validatePackageManifest({ ...legacy, name: bad })
      expect(badRes.ok, bad).toBe(false)
    }
  })

  it('rejects a missing name and a version that is not V_x-y-z', () => {
    const result = validatePackageManifest({ version: '1.0.0', format_version: 'V_0-5-0' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain('name is required')
    expect(result.errors.some((e) => e.includes('version "1.0.0"'))).toBe(true)
  })

  it('rejects a contents path that escapes the package and a malformed digest', () => {
    const result = validatePackageManifest({
      ...legacy,
      contents: [
        { path: '../outside.md', sha256: 'a'.repeat(64) },
        { path: 'ok.md', sha256: 'not-a-digest' },
        { path: 'C:/abs.md', sha256: 'b'.repeat(64) },
      ],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.some((e) => e.includes('contents[0].path'))).toBe(true)
    expect(result.errors.some((e) => e.includes('contents[1].sha256'))).toBe(true)
    expect(result.errors.some((e) => e.includes('contents[2].path'))).toBe(true)
  })

  it('rejects a path listed twice', () => {
    const entry = { path: 'spec_NN.md', sha256: 'c'.repeat(64) }
    const result = validatePackageManifest({ ...legacy, contents: [entry, entry] })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.some((e) => e.includes('listed twice'))).toBe(true)
  })

  it('accepts a package that declares the blueprints it needs', () => {
    const result = validatePackageManifest({
      ...legacy,
      dependencies: [
        { name: 'blueprint-x', version: '^V_0-3-0' },
        { name: 'ShelfNN', version: '~V_1-2-10' },
        { name: 'exact-version', version: 'V_0-1-0' },
      ],
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.manifest.dependencies).toEqual([
      { name: 'blueprint-x', version: '^V_0-3-0' },
      { name: 'ShelfNN', version: '~V_1-2-10' },
      { name: 'exact-version', version: 'V_0-1-0' },
    ])
  })

  it('leaves a manifest without dependencies exactly as it was', () => {
    const result = validatePackageManifest({
      ...legacy,
      distribution_url: 'https://example.com/iNNfo/specs/bluepriNNts/music-bands',
    })
    expect(result).toEqual({
      ok: true,
      manifest: expect.not.objectContaining({ dependencies: expect.anything() }),
    })
  })

  it('rejects a package that depends on itself, naming the entry', () => {
    const result = validatePackageManifest({
      ...legacy,
      name: 'business',
      dependencies: [
        { name: 'sales', version: '^V_0-1-0' },
        { name: 'business', version: '^V_0-1-0' },
      ],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain(
      'dependencies[1] "business" cannot depend on the package itself',
    )
  })

  it('rejects the same dependency name twice, naming the second entry', () => {
    const result = validatePackageManifest({
      ...legacy,
      dependencies: [
        { name: 'sales', version: '^V_0-1-0' },
        { name: 'sales', version: '~V_0-2-0' },
      ],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain('dependencies[1] "sales" is declared twice')
  })

  it('rejects an empty dependency name and an empty version range, naming each entry', () => {
    const result = validatePackageManifest({
      ...legacy,
      dependencies: [
        { name: '', version: '^V_0-1-0' },
        { name: 'sales', version: '  ' },
      ],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain('dependencies[0] must carry a name')
    expect(result.errors).toContain('dependencies[1] "sales".version is required')
  })

  it('rejects a dependency name that the manifest name rule refuses', () => {
    const result = validatePackageManifest({
      ...legacy,
      dependencies: [{ name: 'has space', version: '^V_0-1-0' }],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain(
      'dependencies[0] "has space" must contain only letters, digits, and hyphens',
    )
  })

  it('rejects a version range that is not V_x-y-z, ^V_x-y-z or ~V_x-y-z, naming the entry', () => {
    const result = validatePackageManifest({
      ...legacy,
      dependencies: [
        { name: 'sales', version: '>=V_0-1-0' },
        { name: 'billing', version: '1.2.3' },
        { name: 'reports', version: '^V_0-3' },
      ],
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toContain(
      'dependencies[0] "sales".version ">=V_0-1-0" must be V_x-y-z, ^V_x-y-z or ~V_x-y-z',
    )
    expect(result.errors).toContain(
      'dependencies[1] "billing".version "1.2.3" must be V_x-y-z, ^V_x-y-z or ~V_x-y-z',
    )
    expect(result.errors).toContain(
      'dependencies[2] "reports".version "^V_0-3" must be V_x-y-z, ^V_x-y-z or ~V_x-y-z',
    )
  })

  it('rejects dependencies that is not an array of objects', () => {
    const notArray = validatePackageManifest({ ...legacy, dependencies: 'sales' })
    expect(notArray.ok).toBe(false)
    if (!notArray.ok) expect(notArray.errors).toContain('dependencies must be an array')

    const notObject = validatePackageManifest({ ...legacy, dependencies: ['sales'] })
    expect(notObject.ok).toBe(false)
    if (!notObject.ok) expect(notObject.errors).toContain('dependencies[0] must be an object')
  })
})

describe('toPublicManifest', () => {
  it('drops origin and keeps every publishable field', () => {
    const manifest: PackageManifest = {
      ...legacy,
      license: 'MIT',
      author: { name: 'Someone' },
      public: { tagline: 'Model bands' },
      origin: {
        domain: 'acme-consulting_NN',
        blueprint_version: 'V_0-1-0',
        domain_commit: 'f'.repeat(40),
        extracted_at: '2026-11-26T08:07:03Z',
      },
    }
    const published = toPublicManifest(manifest)
    expect(published).not.toHaveProperty('origin')
    expect(published.public?.tagline).toBe('Model bands')
    const json = JSON.stringify(published)
    expect(json).not.toContain('acme-consulting')
    expect(json).not.toContain('f'.repeat(40))
  })
})

describe('verifyPackageContents', () => {
  const makePackage = (
    files: Record<string, string>,
  ): { dir: string; manifest: PackageManifest } => {
    const dir = join(scratch, `pkg-${Math.random().toString(36).slice(2)}`)
    mkdirSync(dir, { recursive: true })
    const contents = Object.entries(files).map(([path, body]) => {
      const abs = join(dir, path)
      mkdirSync(join(abs, '..'), { recursive: true })
      writeFileSync(abs, body)
      return { path, sha256: sha256Hex(body) }
    })
    return { dir, manifest: { ...legacy, contents } }
  }

  it('passes a package whose bytes match the manifest', async () => {
    const { dir, manifest } = makePackage({
      'spec_NN.md': 'level: 2\n',
      'procedures/a_procedures_NN.md': 'a\n',
    })
    await expect(verifyPackageContents(dir, manifest)).resolves.toEqual({ ok: true, files: 2 })
  })

  it('fails naming a file whose bytes changed', async () => {
    const { dir, manifest } = makePackage({ 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(dir, 'spec_NN.md'), 'tampered\n')
    const result = await verifyPackageContents(dir, manifest)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual(
      expect.objectContaining({ path: 'spec_NN.md', reason: 'mismatch' }),
    )
  })

  it('fails naming a listed file that is gone', async () => {
    const { dir, manifest } = makePackage({ 'spec_NN.md': 'level: 2\n' })
    rmSync(join(dir, 'spec_NN.md'))
    const result = await verifyPackageContents(dir, manifest)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual(
      expect.objectContaining({ path: 'spec_NN.md', reason: 'missing' }),
    )
  })

  it('fails naming a file the manifest does not list', async () => {
    const { dir, manifest } = makePackage({ 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(dir, 'smuggled.md'), 'x\n')
    const result = await verifyPackageContents(dir, manifest)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems).toContainEqual(
      expect.objectContaining({ path: 'smuggled.md', reason: 'unlisted' }),
    )
  })

  it('refuses a manifest with no contents at all', async () => {
    const { dir } = makePackage({ 'spec_NN.md': 'level: 2\n' })
    const result = await verifyPackageContents(dir, { ...legacy })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.problems[0]).toMatchObject({ reason: 'no-contents' })
  })

  it('accepts the manifest and the rendered README without listing them', async () => {
    const { dir, manifest } = makePackage({ 'spec_NN.md': 'level: 2\n' })
    writeFileSync(join(dir, 'blueprint.json'), JSON.stringify(manifest))
    writeFileSync(join(dir, 'README.md'), '# demo\n')
    await expect(verifyPackageContents(dir, manifest)).resolves.toEqual({ ok: true, files: 1 })
  })
})
