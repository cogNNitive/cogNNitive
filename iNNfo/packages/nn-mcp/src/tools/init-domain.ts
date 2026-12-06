import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { DOMAIN_CORE_BLUEPRINTS, isOsShellFile, planDomainScaffold } from '@cognnitive/nn-core'
import { findUninstalledBlueprints, hydrateBlueprint } from '@cognnitive/nn-core/engine/spec'

/**
 * `init_domain`: creates an empty, conformant domaiNN container from the one pure
 * scaffold plan (`planDomainScaffold` in nn-core), then hydrates the core bluepriNNts
 * (`DOMAIN_CORE_BLUEPRINTS`) from the global store, each with a domaiNN lock entry, so the
 * new domaiNN resolves with no global store and no network. It is not a changeset: a
 * changeset lives inside a domain, and the manifest is the record of the domain.
 */

export interface InitDomainResult {
  success: boolean
  dir?: string
  workspace_id?: string
  /** Workspace-relative folders and files that were created. */
  created?: { dirs: string[]; files: string[] }
  /** The core bluepriNNts hydrated into `specs/bluepriNNts/`, in hydration order. */
  hydrated?: Array<{ name: string; version?: string }>
  errors?: Array<{ path: string; message: string; code: string }>
}

export interface InitDomainOptions {
  /** The global bluepriNNt store; defaults to `INNFO_GLOBAL_DIR` or `~/.agents/bluepriNNts`. */
  globalDir?: string
  skillsDir?: string
}

const WORKSPACE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

function fail(path: string, code: string, message: string): InitDomainResult {
  return { success: false, errors: [{ path, code, message: `${code}: ${message}` }] }
}

export async function initDomain(
  dir: string,
  name: string,
  workspaceId?: string,
  options: InitDomainOptions = {},
): Promise<InitDomainResult> {
  if (!dir || !dir.trim()) return fail('dir', 'INVALID_ARGUMENT', 'init_domain requires dir')
  if (!name || !name.trim()) return fail('name', 'INVALID_ARGUMENT', 'init_domain requires name')
  if (workspaceId !== undefined && !WORKSPACE_ID_RE.test(workspaceId.trim())) {
    return fail(
      'workspace_id',
      'INVALID_ARGUMENT',
      `workspace_id "${workspaceId}" must use letters, digits, dot, dash or underscore only`,
    )
  }

  const root = resolve(dir)
  const existing = await stat(root).catch(() => null)
  if (existing) {
    if (!existing.isDirectory())
      return fail('dir', 'DOMAIN_DIR_NOT_EMPTY', `"${root}" exists and is not a directory`)
    // An "empty" directory is one holding no content. Explorer and Finder write
    // their own shell files (`desktop.ini`, `Thumbs.db`, `.DS_Store`) into any
    // folder a user opens, and refusing on those made init_domain unusable on a
    // folder the user had merely looked at. They are left in place, not deleted.
    const content = (await readdir(root)).filter((name) => !isOsShellFile(name))
    if (content.length > 0) {
      return fail(
        'dir',
        'DOMAIN_DIR_NOT_EMPTY',
        `"${root}" is not empty; init_domain only creates a domain in an empty directory`,
      )
    }
  }

  const plan = planDomainScaffold({ name, workspaceId })
  if (!WORKSPACE_ID_RE.test(plan.workspaceId)) {
    return fail(
      'workspace_id',
      'INVALID_ARGUMENT',
      `cannot derive a workspace_id from "${name}"; pass workspace_id explicitly`,
    )
  }

  // Every core bluepriNNt must be installed before anything is written: a half-made
  // domaiNN would not resolve, and hydration never downloads.
  const missing = await findUninstalledBlueprints(DOMAIN_CORE_BLUEPRINTS, options)
  if (missing.length > 0) {
    return fail(
      'blueprints',
      'BLUEPRINT_NOT_INSTALLED',
      `the core bluepriNNt(s) ${missing.map((m) => m.name).join(', ')} are not installed in ` +
        `the global store; nothing was written. Install them with:\n` +
        missing.map((m) => `  ${m.installCommand}`).join('\n'),
    )
  }

  await mkdir(root, { recursive: true })
  for (const rel of plan.dirs) await mkdir(join(root, rel), { recursive: true })
  for (const file of plan.files) {
    const target = join(root, file.path)
    await mkdir(dirname(target), { recursive: true })
    const staging = `${target}.tmp`
    try {
      await writeFile(staging, file.content, 'utf-8')
      await rename(staging, target)
    } catch (err) {
      await rm(staging, { force: true })
      throw err
    }
  }

  const hydrated: Array<{ name: string; version?: string }> = []
  for (const blueprint of DOMAIN_CORE_BLUEPRINTS) {
    const res = await hydrateBlueprint(root, blueprint, options)
    hydrated.push({ name: blueprint, version: res.version })
  }

  return {
    success: true,
    dir: root,
    workspace_id: plan.workspaceId,
    created: { dirs: plan.dirs, files: plan.files.map((f) => f.path) },
    hydrated,
  }
}
