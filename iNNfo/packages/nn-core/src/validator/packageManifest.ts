import { readFile, readdir } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { sha256Hex } from '../writeOnce/fs.js'

/**
 * The manifest of an independent bluepriNNt package.
 *
 * One file describes the package: what it is (`name`, `version`, `format_version`), what the
 * consumer may publish (`license`, `author`, `public`), what it was built from (`origin`), and
 * what it ships (`contents`). The README inside the package and the landing page published
 * later are both renders of this document, so there is no second manifest to drift.
 *
 * `origin` never reaches a renderer: `toPublicManifest` is the only input a renderer accepts,
 * which makes "the source domain is never published" a property of the type rather than a rule
 * someone has to remember.
 */

/** `V_<major>-<minor>-<patch>`, the version shape the whole ecosystem uses. */
export const PACKAGE_VERSION_RE = /^V_\d+-\d+-\d+$/
const SHA256_RE = /^[0-9a-f]{64}$/
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9-]*$/
/**
 * A dependency's version range: the plain version, or the same token behind `^` or `~`. Those are
 * the two forms the ecosystem names, and nothing else is accepted, so a range the installer could
 * not honour is refused at the declaration instead of at resolution time.
 */
const DEPENDENCY_VERSION_RE = /^[\^~]?V_\d+-\d+-\d+$/

export interface PackageAuthor {
  name: string
  url?: string
}

/** What the package was consolidated from. Private: never rendered, never published. */
export interface PackageOrigin {
  domain: string
  blueprint_version?: string
  domain_commit?: string
  extracted_at?: string
}

/** The copy a reader sees. Every field here is safe to publish. */
export interface PackagePublic {
  tagline?: string
  problem?: string
  value?: string
  install?: string
  usage?: string
  links?: Record<string, string>
}

/** One shipped file and the hash of its bytes. */
export interface PackageContent {
  path: string
  sha256: string
}

/**
 * A bluepriNNt package this one needs: the dependency's name and the version range it accepts.
 *
 * This is the declaration only. The installer resolves it to installed bytes through the lock;
 * nothing here knows where those bytes come from, and no dependency is ever shipped as a copy
 * inside the declaring package.
 */
export interface PackageDependency {
  name: string
  version: string
}

export interface PackageManifest {
  name: string
  version: string
  format_version: string
  license?: string
  author?: PackageAuthor
  public?: PackagePublic
  origin?: PackageOrigin
  contents?: readonly PackageContent[]
  distribution_url?: string
  embedded_skills?: readonly string[]
  dependencies?: readonly PackageDependency[]
}

/** The projection every public renderer receives. `origin` is structurally absent. */
export type PublicPackageManifest = Readonly<Omit<PackageManifest, 'origin'>>

export type PackageManifestResult =
  { ok: true; manifest: PackageManifest } | { ok: false; errors: string[] }

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** Package-relative, forward-slash, inside the package: what `contents[].path` may be. */
function isPackagePath(p: string): boolean {
  if (p === '' || p.includes('\\') || isAbsolute(p)) return false
  if (p.startsWith('/') || /^[a-zA-Z]:/.test(p)) return false
  return !p.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
}

/**
 * Validates a manifest read from `blueprint.json`.
 *
 * The four-field manifest every package already ships (`name`, `version`, `format_version`,
 * `distribution_url`) stays valid: the new fields, `dependencies` included, are validated only
 * when present, so adding a check cannot reject a package that predates it.
 */
export function validatePackageManifest(input: unknown): PackageManifestResult {
  const errors: string[] = []
  if (!isObject(input)) return { ok: false, errors: ['manifest must be an object'] }

  const name = input['name']
  if (!nonEmpty(name)) errors.push('name is required')
  else if (!NAME_RE.test(name))
    errors.push(`name "${name}" must contain only letters, digits, and hyphens`)

  for (const key of ['version', 'format_version'] as const) {
    const value = input[key]
    if (!nonEmpty(value)) errors.push(`${key} is required`)
    else if (!PACKAGE_VERSION_RE.test(value)) errors.push(`${key} "${value}" must match V_x-y-z`)
  }

  const license = input['license']
  if (license !== undefined && !nonEmpty(license)) errors.push('license must be a non-empty string')

  const author = input['author']
  if (author !== undefined) {
    if (!isObject(author) || !nonEmpty(author['name'])) errors.push('author must carry a name')
  }

  const pub = input['public']
  if (pub !== undefined && !isObject(pub)) errors.push('public must be an object')

  const origin = input['origin']
  if (origin !== undefined) {
    if (!isObject(origin) || !nonEmpty(origin['domain'])) errors.push('origin must carry a domain')
  }

  const url = input['distribution_url']
  if (url !== undefined) {
    const okUrl = typeof url === 'string' && /^https?:\/\//.test(url)
    if (!okUrl) errors.push('distribution_url must be an http(s) URL')
  }

  const dependencies = input['dependencies']
  if (dependencies !== undefined) {
    if (!Array.isArray(dependencies)) errors.push('dependencies must be an array')
    else {
      const seen = new Set<string>()
      for (const [index, entry] of dependencies.entries()) {
        if (!isObject(entry)) {
          errors.push(`dependencies[${index}] must be an object`)
          continue
        }
        const depName = entry['name']
        const version = entry['version']
        const label = nonEmpty(depName)
          ? `dependencies[${index}] "${depName}"`
          : `dependencies[${index}]`
        if (!nonEmpty(depName)) {
          errors.push(`${label} must carry a name`)
        } else if (!NAME_RE.test(depName)) {
          errors.push(`${label} must contain only letters, digits, and hyphens`)
        } else if (typeof name === 'string' && depName === name) {
          errors.push(`${label} cannot depend on the package itself`)
        } else if (seen.has(depName)) {
          errors.push(`${label} is declared twice`)
        } else {
          seen.add(depName)
        }
        if (!nonEmpty(version)) {
          errors.push(`${label}.version is required`)
        } else if (!DEPENDENCY_VERSION_RE.test(version)) {
          errors.push(`${label}.version "${version}" must be V_x-y-z, ^V_x-y-z or ~V_x-y-z`)
        }
      }
    }
  }

  const contents = input['contents']
  if (contents !== undefined) {
    if (!Array.isArray(contents)) errors.push('contents must be an array')
    else {
      const seen = new Set<string>()
      for (const [index, entry] of contents.entries()) {
        if (!isObject(entry)) {
          errors.push(`contents[${index}] must be an object`)
          continue
        }
        const path = entry['path']
        const sha = entry['sha256']
        if (!nonEmpty(path) || !isPackagePath(path)) {
          errors.push(`contents[${index}].path must be package-relative`)
        } else if (seen.has(path)) {
          errors.push(`contents[${index}].path "${path}" is listed twice`)
        } else {
          seen.add(path)
        }
        if (typeof sha !== 'string' || !SHA256_RE.test(sha)) {
          errors.push(`contents[${index}].sha256 must be a 64-character hex digest`)
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, manifest: input as unknown as PackageManifest }
}

/** The only input a renderer may receive: everything the reader sees, and no origin. */
export function toPublicManifest(manifest: PackageManifest): PublicPackageManifest {
  const { origin: _origin, ...rest } = manifest
  return rest
}

export interface ContentProblem {
  path: string
  reason: 'missing' | 'mismatch' | 'unlisted' | 'no-contents'
  expected?: string
  actual?: string
}

export type VerifyContentsResult =
  { ok: true; files: number } | { ok: false; problems: ContentProblem[] }

/** Every file under `root`, as package-relative forward-slash paths. */
async function listPackageFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const abs = join(entry.parentPath ?? root, entry.name)
    files.push(relative(root, abs).split(sep).join('/'))
  }
  return files.sort()
}

/**
 * The two files a package derives from its manifest rather than shipping as authored content:
 * the manifest itself (which cannot carry the hash of its own bytes) and the README rendered
 * from it. `contents` covers everything else, and verification allows exactly these two to be
 * present without being listed.
 */
const GENERATED_PACKAGE_FILES = new Set(['blueprint.json', 'README.md'])

/**
 * Compares a package directory against its manifest.
 *
 * Reads only: a missing file, a byte that no longer matches its hash, or an authored file the
 * manifest does not list each fail, and nothing is written. `blueprint.json` and `README.md`
 * are derived, so they are expected without being listed. The caller installs only on `ok`, so
 * a tampered archive never half-lands.
 */
export async function verifyPackageContents(
  root: string,
  manifest: PackageManifest,
): Promise<VerifyContentsResult> {
  if (!manifest.contents || manifest.contents.length === 0) {
    return { ok: false, problems: [{ path: '.', reason: 'no-contents' }] }
  }
  const problems: ContentProblem[] = []
  const listed = new Set<string>()
  const base = resolve(root)

  for (const entry of manifest.contents) {
    const abs = resolve(base, entry.path)
    if (abs !== base && !abs.startsWith(base + sep)) {
      problems.push({ path: entry.path, reason: 'missing' })
      continue
    }
    listed.add(entry.path)
    let bytes: Buffer
    try {
      bytes = await readFile(abs)
    } catch {
      problems.push({ path: entry.path, reason: 'missing' })
      continue
    }
    const actual = sha256Hex(bytes)
    if (actual !== entry.sha256) {
      problems.push({ path: entry.path, reason: 'mismatch', expected: entry.sha256, actual })
    }
  }

  for (const file of await listPackageFiles(base)) {
    if (!listed.has(file) && !GENERATED_PACKAGE_FILES.has(file)) {
      problems.push({ path: file, reason: 'unlisted' })
    }
  }

  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, files: manifest.contents.length }
}
