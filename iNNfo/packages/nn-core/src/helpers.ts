/**
 * Additive helpers for the format-core programmatic surface.
 * These do NOT change any existing behavior — they provide convenience
 * wrappers that the MCP server consumes.
 */
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { parseFrontmatter, parseKnowledge } from './parser/index.js'
import {
  buildDomainIndex,
  type DomainModelInput,
  type StorageDeclarationsResolver,
} from './domain/index.js'
import { isModelCandidate, isExcludedPath, parseName } from './naming/contract.js'
import { isDomainRoot } from './scope/root.js'

/* ── Version resolution ──────────────────────────────────────── */

/**
 * Read a model's own version from its frontmatter `knowledge_version`
 * (e.g. `V_1-0-0`). Returns `null` when absent or empty; the legacy version
 * key is not used as a source (the validator rejects it).
 */
export function resolveKnowledgeVersion(frontmatter: Record<string, unknown>): string | null {
  const v = frontmatter.knowledge_version
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

/* ── Model scanning ──────────────────────────────────────────── */

export interface KnowledgeInfo {
  /** Hierarchical model id from the domain index (compact stem without `_NN`, or an instance id) */
  id: string
  /** Absolute filesystem path */
  path: string
  /** Version read from frontmatter `knowledge_version`, e.g. `V_0-1-2` */
  version: string | null
}

const MD_FILE_RE = /\.md$/i

/**
 * Directories that must never be scanned for model files, at any depth.
 *
 * `specs` is pruned so the walk never enters a published bluepriNNt package.
 *
 * `assets` and `procedures` are deliberately NOT pruned. A `placement::` may put a
 * distributed instance under `{container}/assets/{slug}/` (the iNNfo Series/Video
 * declaration), so `assets` can hold the domaiNN's own models; the package's `assets/`
 * only ever holds binaries, which this walk skips by extension. Pruning either one
 * dropped live models from `list_knowledge` and from the domain index.
 */
const IGNORED_DIRS = new Set(['backups', 'archive', 'specs', 'node_modules', '.git'])

function isIgnoredDir(name: string): boolean {
  return name.startsWith('.') || IGNORED_DIRS.has(name.toLowerCase())
}

/**
 * The domaiNN's change ledger folder. It holds only changesets (changes spec: a changeset
 * "lives in the changes/ directory at the domain root"), never a model, so discovery prunes
 * it before reading anything: thousands of changesets must not cost a model lookup. Only the
 * walked root's own folder is pruned; a deeper folder that happens to be named `changes` is
 * ordinary content, and a nested domaiNN is skipped whole anyway.
 */
export const DOMAIN_CHANGES_DIR = 'changes'

/** True when `name`, a direct child of the domain root, is its change ledger folder. */
export function isDomainChangesDir(name: string): boolean {
  return name.toLowerCase() === DOMAIN_CHANGES_DIR
}

/**
 * `collectModels()` and `isReconcilableModel()` share ONE discoverable-model
 * predicate (`isModelCandidate`, `naming/contract.ts`) instead of two
 * divergent ones (H6). Walk-level directory pruning stays here: it walks
 * ABSOLUTE paths and prunes `node_modules`, `.git`, dot-dirs and
 * `IGNORED_DIRS` at every level, which `isIgnoredPath` (workspace-relative,
 * first-segment only) does not replace.
 *
 * Per-file order, cheapest checks first: extension -> `index.md` skip ->
 * `_NN.md` name (cheap, no I/O) -> read + parse frontmatter -> shared
 * predicate. Only `_NN.md` candidates are ever read from disk.
 */
interface RawModelCandidate {
  relPath: string
  path: string
  version: string | null
  input: DomainModelInput
}

/** `(concept, slug)` of every element of a document; a document that does not parse has none. */
function elementsOf(content: string): DomainModelInput['elements'] {
  try {
    const out: Array<{ concept: string; slug: string }> = []
    for (const [concept, nodes] of parseKnowledge(content).elements.entries()) {
      for (const node of nodes) if (node.slug) out.push({ concept, slug: node.slug })
    }
    return out
  } catch {
    return []
  }
}

function matricesOf(content: string): DomainModelInput['matrices'] {
  try {
    return parseKnowledge(content).matrices.map((m) => ({
      name: m.name,
      cells: m.cells.map((c) => ({ row: c.row, col: c.col, value: c.value })),
      ...(m.rows ? { rows: [...m.rows] } : {}),
      ...(m.cols ? { cols: [...m.cols] } : {}),
    }))
  } catch {
    return []
  }
}

/**
 * The value each concept's own elements declare, keyed by `<concept>.<field>` in lower case.
 *
 * Every declared field is recorded, not only `status`: which field carries a concept's
 * lifecycle is the bluepriNNt's decision (`status` in coNNtent, `state` in executions), so
 * discovery records them all and the index asks for the one the bluepriNNt declares. The
 * first element of a concept wins, which is its instance root for a distributed model.
 */
function statusesOf(content: string): DomainModelInput['statuses'] {
  try {
    const parsed = parseKnowledge(content)
    const out: Record<string, string> = {}
    for (const [concept, elements] of parsed.elements) {
      const prefix = concept.toLowerCase() + '.'
      for (const element of elements) {
        for (const [field, value] of Object.entries(element.fields)) {
          if (typeof value !== 'string') continue
          const trimmed = value.trim()
          if (trimmed === '') continue
          const key = prefix + field.toLowerCase()
          if (out[key] === undefined) out[key] = trimmed
        }
      }
    }
    return Object.keys(out).length > 0 ? out : undefined
  } catch {
    return undefined
  }
}

async function collectModels(
  dir: string,
  rootDir: string,
  candidates: RawModelCandidate[],
): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (isIgnoredDir(entry.name)) continue
      if (dir === rootDir && isDomainChangesDir(entry.name)) continue
      const child = join(dir, entry.name)
      // A nested domaiNN is its own root: its models are not the outer domaiNN's.
      if (isDomainRoot(child)) continue
      await collectModels(child, rootDir, candidates)
      continue
    }
    if (!entry.isFile()) continue
    if (!MD_FILE_RE.test(entry.name)) continue
    if (entry.name.toLowerCase() === 'index.md') continue
    if (parseName(entry.name).kind !== 'nn') continue

    const filePath = join(dir, entry.name)
    const relPath = relative(rootDir, filePath).split('\\').join('/')
    if (isExcludedPath(relPath)) continue

    let frontmatter: Record<string, unknown> | null = null
    let content = ''
    try {
      content = await readFile(filePath, 'utf-8')
      frontmatter = parseFrontmatter(content)
    } catch (err) {
      /* v8 ignore start */
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        console.warn(`[helpers] Failed to read or parse candidate model ${filePath}: ${err}`)
      }
      /* v8 ignore stop */
      continue
    }
    if (!frontmatter) continue
    if (!isModelCandidate({ path: relPath, frontmatter })) continue

    const version = resolveKnowledgeVersion(frontmatter)

    candidates.push({
      relPath,
      path: filePath,
      version,
      input: {
        path: relPath,
        frontmatter,
        elements: elementsOf(content),
        ...(() => {
          const statuses = statusesOf(content)
          return statuses ? { statuses } : {}
        })(),
        matrices: matricesOf(content),
      },
    })
  }
}

/** A discovered model: the plain-data input of the domain index plus its absolute path. */
export interface DiscoveredDomainModel {
  input: DomainModelInput
  path: string
  version: string | null
}

/**
 * Walk a domaiNN and describe every discoverable model as domain-index input
 * (skips `backups`, `archive`, `specs`, `node_modules`, `.git`, dot-directories,
 * the root's `changes/` ledger and nested domaiNNs). Discovery is path-agnostic: a misplaced instance is
 * still listed.
 */
export async function discoverDomainModels(rootDir: string): Promise<DiscoveredDomainModel[]> {
  const candidates: RawModelCandidate[] = []
  await collectModels(rootDir, rootDir, candidates)
  return candidates.map((c) => ({ input: c.input, path: c.path, version: c.version }))
}

/** Resolver used when the caller supplies none: no bluepriNNt declares storage, every model is compact. */
const NO_DECLARATIONS: StorageDeclarationsResolver = () => new Map()

/**
 * Scan a root directory (recursively) for discoverable iNNfo model files
 * (`_NN.md`, `level: 3`, resolvable `parent_spec` - see `isModelCandidate`).
 *
 * Ids come from the domain index: a compact model's id is its file stem
 * without `_NN`; an instance model's id is hierarchical. No id is a path, and
 * a stem shared by two files is never rewritten (the index reports
 * `DUPLICATE_MODEL_ID`; both files are listed under that id).
 * Returns an array of `KnowledgeInfo` sorted by id.
 */
export async function listKnowledge(
  rootDir: string,
  opts?: { declarations?: StorageDeclarationsResolver },
): Promise<KnowledgeInfo[]> {
  const found = await discoverDomainModels(rootDir)
  const byRel = new Map(found.map((f) => [f.input.path, f]))
  const index = buildDomainIndex(
    found.map((f) => f.input),
    opts?.declarations ?? NO_DECLARATIONS,
  )
  const models: KnowledgeInfo[] = []
  for (const m of index.models) {
    const f = byRel.get(m.path)
    if (f) models.push({ id: m.id, path: f.path, version: f.version })
  }
  models.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.path < b.path ? -1 : 1))
  return models
}
