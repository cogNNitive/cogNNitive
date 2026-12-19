import { readFile, writeFile, readdir, stat } from 'node:fs/promises'
import { join, relative, basename as pathBasename } from 'node:path'
import {
  ENTRYPOINT_FILENAME,
  catalogKindOf,
  reconcileManifest,
  isReconcilableModel,
  parseFrontmatter,
  parentSpecNameOf,
  displayStem,
  isDomainChangesDir,
} from '../../index.js'
import type {
  DiscoveredCatalog,
  DiscoveredModel,
  ManifestChange,
  CandidateFile,
} from '../../index.js'
import {
  buildNodeDomainIndex,
  duplicateIdCollisions,
  type ModelIdCollisionDiagnostic,
} from './domain-index.js'

/**
 * sync_workspace_manifest — the headless (MCP) caller of `reconcileManifest`
 * (AD-09: an nn-mcp tool, not a new actioNN CLI binary). Mirrors the
 * editor's write-guard: only writes when a mutating change was computed.
 */

export interface SyncWorkspaceManifestInput {
  root?: string
  dry_run?: boolean
}

export interface SyncWorkspaceManifestResult {
  dry_run: boolean
  manifest_path: string
  changes: ManifestChange[]
  /** Repeated model ids among the discovered models: warnings, never a failure. */
  collisions: ModelIdCollisionDiagnostic[]
  diff?: string
  written: boolean
}

/** Directories that are never worth walking into looking for model files. */
const SKIP_DIR_NAMES = new Set(['node_modules', '.git'])

function toRelative(root: string, filePath: string): string {
  return relative(root, filePath).replace(/\\/g, '/')
}

/**
 * Every `.md` under `dir`. The root's `changes/` ledger is pruned before it is read: it holds
 * only changesets, which are neither models nor catalogs.
 */
async function walkMarkdownFiles(dir: string, out: string[] = [], root = dir): Promise<string[]> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (err) {
    /* v8 ignore start */
    // swallow deliberately: a workspace dir may legitimately not exist.
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      console.warn(`[workspace-sync] Failed to readdir ${dir}: ${err}`)
    }
    return out
    /* v8 ignore stop */
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (SKIP_DIR_NAMES.has(entry.name)) continue
      if (dir === root && isDomainChangesDir(entry.name)) continue
      const child = join(dir, entry.name)
      // A nested domaiNN is its own root: the outer manifest does not absorb it.
      if (await hasEntrypoint(child)) continue
      await walkMarkdownFiles(child, out, root)
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      out.push(join(dir, entry.name))
    }
  }
  return out
}

/** True when `dir` holds its own `domaiNN_NN.md`, i.e. it is a (nested) domaiNN root. */
async function hasEntrypoint(dir: string): Promise<boolean> {
  try {
    return (await stat(join(dir, ENTRYPOINT_FILENAME))).isFile()
  } catch {
    return false
  }
}

async function discoverManifestInput(
  root: string,
  manifestRelPath: string,
): Promise<{ models: DiscoveredModel[]; catalogs: DiscoveredCatalog[] }> {
  const files = await walkMarkdownFiles(root)
  const models: DiscoveredModel[] = []
  const catalogs: DiscoveredCatalog[] = []

  for (const filePath of files) {
    const relPath = toRelative(root, filePath)
    let content: string
    try {
      content = await readFile(filePath, 'utf-8')
    } catch (err) {
      /* v8 ignore start */
      // swallow deliberately: an unreadable md file is skipped.
      console.warn(`[workspace-sync] Failed to read ${filePath}: ${err}`)
      continue
      /* v8 ignore stop */
    }

    const frontmatter = (parseFrontmatter(content) ?? {}) as Record<string, unknown>
    const candidate: CandidateFile = { path: relPath, frontmatter }
    const title =
      typeof frontmatter['title'] === 'string' ? (frontmatter['title'] as string).trim() : ''
    const name = title !== '' ? title : displayStem(pathBasename(relPath))

    // The catalog sections link a catalog document; the kNNowledge section owns
    // the discovered models. A catalog is never a model entry and vice versa.
    const catalogKind = catalogKindOf(candidate)
    if (catalogKind) {
      catalogs.push({ kind: catalogKind, path: relPath, name })
      continue
    }
    if (!isReconcilableModel(candidate, manifestRelPath)) continue

    models.push({ path: relPath, name, template: parentSpecNameOf(frontmatter) })
  }

  return { models, catalogs }
}

/**
 * Builds a single-hunk unified diff between two full-file strings. Not a
 * general Myers diff — sufficient for `reconcileManifest`'s always-localized
 * edits (status flips, appended blocks), which never touch more than one
 * contiguous region of the file.
 */
export function buildUnifiedDiff(oldContent: string, newContent: string, path: string): string {
  if (oldContent === newContent) return ''
  const oldLines = oldContent.split('\n')
  const newLines = newContent.split('\n')

  let prefix = 0
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix++
  }

  let oldEnd = oldLines.length
  let newEnd = newLines.length
  while (oldEnd > prefix && newEnd > prefix && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--
    newEnd--
  }

  const removed = oldLines.slice(prefix, oldEnd)
  const added = newLines.slice(prefix, newEnd)

  const header = [
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -${prefix + 1},${removed.length} +${prefix + 1},${added.length} @@`,
  ]
  const body = [...removed.map((l) => `-${l}`), ...added.map((l) => `+${l}`)]
  return [...header, ...body].join('\n')
}

/**
 * Reconciles the domain manifest against the documents the workspace is
 * actually made of: every `# NN kNNowledge` entry against the discovered
 * Level-3 models, and the `# NN Sources`, `# NN Procedures` and `# NN
 * Artifacts` pointers against the discovered catalog documents. `dry_run`
 * (default `true`) reports `changes`/`diff` without writing.
 */
export async function syncWorkspaceManifest(
  root: string,
  options: { dry_run?: boolean } = {},
): Promise<SyncWorkspaceManifestResult> {
  const dryRun = options.dry_run !== false

  if (!(await hasEntrypoint(root))) {
    return { dry_run: dryRun, manifest_path: '', changes: [], collisions: [], written: false }
  }
  const manifestPath = join(root, ENTRYPOINT_FILENAME)

  const manifestRelPath = toRelative(root, manifestPath)
  const manifestContent = await readFile(manifestPath, 'utf-8')
  const { models, catalogs } = await discoverManifestInput(root, manifestRelPath)
  const reconciled = reconcileManifest(manifestContent, models, catalogs)
  const { content } = reconciled
  const changes = await sayWhatIsOnDisk(root, reconciled.changes)

  // A report-only change (skipped-not-owned, missing-target) never writes: the
  // write follows the CONTENT, so a record that mutates nothing is not a write.
  const mutating = content !== manifestContent
  let written = false
  let diff: string | undefined

  if (mutating) {
    diff = buildUnifiedDiff(manifestContent, content, manifestRelPath)
    if (!dryRun) {
      await writeFile(manifestPath, content, 'utf-8')
      written = true
    }
  }

  return {
    dry_run: dryRun,
    manifest_path: manifestRelPath,
    changes,
    collisions: duplicateIdCollisions((await buildNodeDomainIndex(root)).index),
    ...(diff !== undefined ? { diff } : {}),
    written,
  }
}

/**
 * `reconcileManifest` is pure and only knows the discovered models, so it reports an entry
 * outside them as "file missing". The file may well be there: a procedures or sources document is
 * a catalog document, and the naming contract excludes other files from the models. Say which.
 */
async function sayWhatIsOnDisk(root: string, changes: ManifestChange[]): Promise<ManifestChange[]> {
  const out: ManifestChange[] = []
  for (const change of changes) {
    const reason = (change as { reason?: string }).reason
    if (
      change.kind === 'skipped-not-owned' &&
      reason?.startsWith('file missing') &&
      (await stat(join(root, change.path)).then(
        (s) => s.isFile(),
        () => false,
      ))
    )
      out.push({
        ...change,
        reason:
          'file present on disk, but not a kNNowledge model (a procedures or sources document, or a file the naming contract excludes), entry not tool-owned',
      } as ManifestChange)
    else out.push(change)
  }
  return out
}

export const syncDomainManifest = syncWorkspaceManifest
