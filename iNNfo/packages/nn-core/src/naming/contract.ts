/**
 * NN naming contract: the ONLY place that defines what a `*_NN.md` filename
 * means, which role a file plays, how write-once families are keyed and
 * ordered, and how UTC stamps are spelled.
 *
 * Browser-safe and pure: no `fs`, no `path`, no `process`. Consumers import the
 * predicates; `scripts/lib/nn-name-regex-guard.js` fails the build when a
 * second `_NN.md` pattern appears elsewhere.
 */

import { natureOfBlueprint, roleOfBlueprint } from '../schema/nature.js'

export const ENTRYPOINT_FILENAME = 'domaiNN_NN.md'
export const SPEC_FILENAME = 'spec_NN.md'
export const SIDECAR_BLUEPRINT = 'sidecar'

/** The single `_NN.md` filename pattern (case-insensitive). */
const NN_SUFFIX_RE = /_NN\.md$/i
/** `<file>.<ext>_sidecar_NN.md`: group 1 is the subject path (extension required). */
const SIDECAR_PATH_RE = /^(.*\.[^./\\]+)_sidecar_NN\.md$/i
/** Terminal write-once suffix of a stem: `_<YYYYMMDDTHHmmssZ>[-<seq>]`. */
const STAMP_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z)(?:-(\d+))?$/
/**
 * Terminal changeset stem: `<prefix>_<stamp>[-<contentHash>][-<seq>]`. The content hash
 * is the 8-hex-char sha256 prefix that keeps two checkouts writing different changes in
 * the same second apart; a name without it keeps reading as `seq` 1 (legacy ids).
 */
const CHANGESET_STEM_SUFFIX_RE = /^(.+)_(\d{8}T\d{6}Z(?:[0-9a-f]{8})?(?:-\d+)?)$/
const CHANGESET_STAMP_RE = /^(\d{8}T\d{6}Z)/
const CHANGESET_SEQ_RE = /-(\d+)$/

export interface UtcStamp {
  /** `YYYYMMDDTHHmmssZ` */
  stamp: string
  /** 1 means no tie-break number is spelled in the name. */
  seq: number
}

export type ParsedName =
  | { kind: 'nn'; basename: string; stem: string; sidecarOf?: string }
  | { kind: 'file'; basename: string; key: string; ext: string; stamp?: UtcStamp }

/** Last path segment, tolerating both separators. */
function baseOf(path: string): string {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return i < 0 ? path : path.slice(i + 1)
}

export function parseName(basename: string): ParsedName {
  if (NN_SUFFIX_RE.test(basename)) {
    const stem = basename.replace(NN_SUFFIX_RE, '')
    const sidecar = SIDECAR_PATH_RE.exec(basename)
    return sidecar
      ? { kind: 'nn', basename, stem, sidecarOf: sidecar[1] }
      : { kind: 'nn', basename, stem }
  }
  const dot = basename.lastIndexOf('.')
  const hasExt = dot > 0
  const stem = hasExt ? basename.slice(0, dot) : basename
  const ext = hasExt ? basename.slice(dot + 1) : ''
  const m = STAMP_SUFFIX_RE.exec(stem)
  if (!m) return { kind: 'file', basename, key: stem, ext }
  return {
    kind: 'file',
    basename,
    key: m[1],
    ext,
    stamp: { stamp: m[2], seq: m[3] ? Number(m[3]) : 1 },
  }
}

/** `<stem>_NN.md`, appending `_<bp>` unless the stem already equals or ends with it. */
export function formatNNName(stem: string, blueprint: string): string {
  const s = stem.toLowerCase()
  const bp = blueprint.toLowerCase()
  const conforms = s === bp || s.endsWith(`_${bp}`)
  return conforms ? `${stem}_NN.md` : `${stem}_${blueprint}_NN.md`
}

/**
 * File name of an instance model (design A4): derived from the slug of the folder that holds
 * it, never from the container or the concept. Equal names in different folders are legal
 * because instance identity is hierarchical.
 */
export function instanceFileName(folderSlug: string, blueprint: string): string {
  return formatNNName(folderSlug, blueprint)
}

/** `null` when `path` carries the name derived from `folderSlug`; otherwise the expected name. */
export function checkInstanceName(
  path: string,
  folderSlug: string,
  blueprint: string,
): { expected: string } | null {
  const expected = instanceFileName(folderSlug, blueprint)
  return baseOf(path).toLowerCase() === expected.toLowerCase() ? null : { expected }
}

export function formatMemberName(key: string, ext: string, stamp?: UtcStamp): string {
  const suffix = stamp ? `_${stamp.stamp}${stamp.seq > 1 ? `-${stamp.seq}` : ''}` : ''
  return `${key}${suffix}${ext ? `.${ext}` : ''}`
}

export function sidecarPathOf(rawPath: string): string {
  return `${rawPath}_sidecar_NN.md`
}

export function rawPathOfSidecar(sidecarPath: string): string | null {
  const m = SIDECAR_PATH_RE.exec(sidecarPath)
  return m ? m[1] : null
}

/** Display name of a document name or path: drops `_NN.md`, else a plain `.md`, else unchanged. */
export function displayStem(basename: string): string {
  if (NN_SUFFIX_RE.test(basename)) return basename.replace(NN_SUFFIX_RE, '')
  return basename.replace(/\.md$/i, '')
}

const BLUEPRINT_SCOPE_PREFIX = 'bluepriNNt:'

/** Procedure id: the stem minus a trailing `_procedures`, lower-cased, underscores to hyphens. */
export function procedureIdOf(basename: string): string {
  return displayStem(baseOf(basename))
    .replace(/_procedures$/i, '')
    .toLowerCase()
    .replace(/_/g, '-')
}

/**
 * Procedure id of a document read in a scope. The blueprint guide, `usage_procedures_NN.md`, is the
 * one file name every package ships, so inside a `bluepriNNt:<package>` scope its id carries the
 * package (`<package>-usage`). The bare `usage` would be one id for every package, and the nearest
 * package would shadow all the others.
 */
export function procedureIdInScope(basename: string, scope: string): string {
  const id = procedureIdOf(basename)
  return id === 'usage' && scope.startsWith(BLUEPRINT_SCOPE_PREFIX)
    ? `${scope.slice(BLUEPRINT_SCOPE_PREFIX.length)}-usage`
    : id
}

export type Role =
  | 'entrypoint'
  | 'spec'
  | 'sidecar'
  | 'catalog'
  | 'procedure'
  | 'knowledge'
  | 'source'
  | 'artifact'
  | 'changeset'
  | 'procedure-run'

/**
 * Workspace roots whose contents are never discovered, cited, or projected.
 * Roots only: nested folders are not excluded by this set.
 */
export const IGNORED_DIRECTORIES: ReadonlySet<string> = new Set(['backups', 'archive', 'specs'])

/**
 * Leading blueprint token of a `parent_spec` name: lower-cased, before the first `_`
 * (`cognnitive_V_0-1-0` -> `cognnitive`, `sources` -> `sources`). Faithful to the former
 * regex's leading-token semantics, including versioned and suffixed blueprint names.
 */
export function coreBlueprintKey(parentSpecName?: string): string {
  return (parentSpecName ?? '').trim().toLowerCase().split('_')[0]
}

function segmentsOf(path: string): string[] {
  return path
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s && s !== '.')
}

/**
 * Role of a file: a pure function of basename, `parent_spec` name, and sidecar presence.
 * Never reads the folder.
 *
 * The blueprint contributes its declared `nature.role` (through the compiled
 * `roleOfBlueprint` projection), never a second role map of its own. The `procedures`
 * blueprint is the one blueprint that produces two roles, so it is the only branch that
 * lets the document's own name decide: `procedures_NN.md` is the catalog, every other
 * document is a procedure.
 */
export function roleOf(i: { path: string; parentSpecName?: string; hasSidecar?: boolean }): Role {
  const base = baseOf(i.path)
  const parsed = parseName(base)
  if (parsed.kind === 'file') return i.hasSidecar ? 'source' : 'artifact'
  if (parsed.sidecarOf !== undefined) return 'sidecar'
  const lower = base.toLowerCase()
  if (lower === ENTRYPOINT_FILENAME.toLowerCase()) return 'entrypoint'
  if (lower === SPEC_FILENAME.toLowerCase()) return 'spec'
  const bp = coreBlueprintKey(i.parentSpecName)
  // A blueprint declares its role once, in `nature.role`; the document shape only wins
  // where one blueprint produces two roles and its own name is the discriminator.
  const declared = roleOfBlueprint(bp)
  if (bp === 'procedures' && declared === 'procedure') {
    return parsed.stem.toLowerCase() === 'procedures' ? 'catalog' : 'procedure'
  }
  return declared ?? 'knowledge'
}

/**
 * True for a procedure document: a non-sidecar `_NN.md` whose stem ends in `_procedures`
 * (`x_procedures_NN.md`). This is the name-only form of the contract rule that
 * `checkNameInvariant` enforces (a stem ends in `_<bluepriNNt>`) and `roleOf` reads
 * (`procedures_NN.md` is the catalog, any other `procedures` document a procedure). It is the
 * one rule every procedure loader applies; catalogs, specs and other documents are not procedures.
 */
export function isProcedureDocument(nameOrPath: string): boolean {
  const parsed = parseName(baseOf(nameOrPath))
  return parsed.kind === 'nn' && parsed.sidecarOf === undefined && /_procedures$/i.test(parsed.stem)
}

/** Scope rule (not a role): ignored roots, any `archive` or `staging` segment, any dot-prefixed segment. */
export function isExcludedPath(path: string): boolean {
  const segs = segmentsOf(path)
  if (segs.length > 0 && IGNORED_DIRECTORIES.has(segs[0])) return true
  return hasHiddenSegment(path)
}

/**
 * The part of `isExcludedPath` that says "this file is stashed or in flight", leaving the
 * ignored-root rule out: an `archive`, a `staging` or a dot-prefixed segment at any depth.
 * `isConsoleModel` needs the two apart, because a procedure under `specs/` is a document a
 * domain reads, while the same procedure under `archive/` is still hidden.
 */
function hasHiddenSegment(path: string): boolean {
  return segmentsOf(path).some(
    (s) => s === 'archive' || s === 'staging' || (s.startsWith('.') && s !== '..'),
  )
}

/**
 * THE regenerable-view predicate (change-provenance A8): console exports
 * (`artifacts/<name>_console/**`) and the `Impact_Audit_report*` family are
 * regenerable from the log, so they never need a `produce_artifact` record.
 * Shared by the projection and gc, so there is no per-caller exemption list.
 */
export function isRegenerableView(path: string): boolean {
  const normalized = String(path ?? '')
    .replace(/\\/g, '/')
    .toLowerCase()
  if (!normalized) return false
  const segs = normalized.split('/').filter((seg) => seg.length > 0)
  if (segs[0] !== 'artifacts') return false
  if (segs.length >= 3 && segs[1].endsWith('_console')) return true
  return segs.length === 2 && /^impact_audit_report.*\.md$/.test(segs[1])
}

/** Family identity `(dir, key, ext)`; `null` for `_NN.md` documents, which are not write-once families. */
export function familyOf(path: string): { dir: string; key: string; ext: string } | null {
  const normalized = path.replace(/\\/g, '/')
  const parsed = parseName(baseOf(normalized))
  if (parsed.kind !== 'file') return null
  const slash = normalized.lastIndexOf('/')
  return { dir: slash < 0 ? '' : normalized.slice(0, slash), key: parsed.key, ext: parsed.ext }
}

/**
 * The UTC stamp a changeset document name carries, `<prefix>_<stamp>[-<hash>][-<seq>]_changes_NN.md`.
 * `null` for any other name. The single definition of the changeset stamp. The optional
 * 8-hex content hash is ignored here: the stamp and `seq` order the change log.
 */
export function changesetStampOf(nameOrPath: string): UtcStamp | null {
  const parsed = parseName(baseOf(nameOrPath))
  if (parsed.kind !== 'nn' || parsed.sidecarOf !== undefined) return null
  if (!/_changes$/i.test(parsed.stem)) return null
  const m = CHANGESET_STEM_SUFFIX_RE.exec(parsed.stem.slice(0, -'_changes'.length))
  if (!m) return null
  const sm = CHANGESET_STAMP_RE.exec(m[2])
  const qm = CHANGESET_SEQ_RE.exec(m[2])
  return sm ? { stamp: sm[1], seq: qm ? Number(qm[1]) : 1 } : null
}

/** Name-only order within a family: unsuffixed first, then `(stamp, seq)` numerically. Never reads mtime. */ export function compareMembers(
  a: string,
  b: string,
): number {
  const pa = parseName(baseOf(a))
  const pb = parseName(baseOf(b))
  const sa = pa.kind === 'file' ? pa.stamp : undefined
  const sb = pb.kind === 'file' ? pb.stamp : undefined
  if (!sa && !sb) return 0
  if (!sa) return -1
  if (!sb) return 1
  if (sa.stamp !== sb.stamp) return sa.stamp < sb.stamp ? -1 : 1
  return sa.seq - sb.seq
}

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** The only timestamp formatter: UTC, `YYYYMMDDTHHmmssZ`. */
export function formatUtcStamp(at: Date): string {
  return (
    `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}` +
    `T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}Z`
  )
}

/**
 * Next write-once stamp: clamps to `max(now, latest.stamp)` so a new member
 * always sorts after the latest one, and bumps `seq` when the second is taken.
 */
export function nextStamp(at: Date, latest?: UtcStamp): UtcStamp {
  const now = formatUtcStamp(at)
  if (!latest || latest.stamp < now) return { stamp: now, seq: 1 }
  return { stamp: latest.stamp, seq: latest.seq + 1 }
}

/** Windows MAX_PATH (260) minus the terminator. */
const WIN32_PATH_LIMIT = 259

export function checkPathBudget(
  absPath: string,
  platform: string,
): { ok: true } | { ok: false; limit: 259; length: number } {
  if (platform === 'win32' && absPath.length > WIN32_PATH_LIMIT) {
    return { ok: false, limit: WIN32_PATH_LIMIT, length: absPath.length }
  }
  return { ok: true }
}

/** Reads `frontmatter.parent_spec.name`. */
export function parentSpecNameOf(frontmatter: Record<string, unknown>): string | undefined {
  const parentSpec = frontmatter['parent_spec']
  if (!parentSpec) return undefined
  if (typeof parentSpec === 'object') {
    const name = (parentSpec as { name?: unknown }).name
    return typeof name === 'string' ? name : undefined
  }
  return undefined
}

/**
 * The root `sources/` folder holds raw material (imports, conversations): an `_NN.md` there,
 * such as an old domain imported as a source, is evidence, never a model. The folder name
 * is matched case-insensitively because Windows folders keep whatever casing they were made with.
 */
export function isUnderRootSources(path: string): boolean {
  return segmentsOf(path)[0]?.toLowerCase() === 'sources'
}

/**
 * THE discovery predicate: an `_NN.md` document that is content (the `knowledge` role) or
 * the root of a run (`procedure-run`), Level 3 with a `parent_spec`, outside every
 * excluded path. Sidecars, lineage records, catalogs, procedures, the entrypoint and specs
 * are never models: a role says what a document IS, so a new content role is added here
 * once, deliberately, instead of being picked up by an implicit fallback.
 */
export function isModelCandidate(f: {
  path: string
  frontmatter: Record<string, unknown>
}): boolean {
  if (f.frontmatter['level'] !== 3) return false
  if (!f.frontmatter['parent_spec']) return false
  if (isExcludedPath(f.path)) return false
  if (isUnderRootSources(f.path)) return false
  if (parseName(baseOf(f.path)).kind !== 'nn') return false
  // A run-recording blueprint declares 'procedure-run' and is still a model: the role
  // names what a document IS, never whether it is content. Only shapes that are not
  // standalone documents are excluded.
  const role = roleOf({ path: f.path, parentSpecName: parentSpecNameOf(f.frontmatter) })
  return role === 'knowledge' || role === 'procedure-run'
}

/**
 * The console's model notion: a `knowledge` model, a `procedures` model (a Level-3
 * procedure document, which feeds the procedures blueprint's Procedure view), or any
 * document whose blueprint declares a `nature` — a declared collection surfaces ("if you
 * declare it, it shows", change A D5). `list_knowledge`, discovery and the lineage
 * projection keep using `isModelCandidate` (knowledge only).
 *
 * Every procedure document surfaces, wherever the domain keeps it (`procedures/` included):
 * it holds its own `Procedure` header, so it is its own entry of the derived catalog and
 * never a submodel reached from another document.
 */
/**
 * The roles a document still counts as a model from, wherever it lives: content, a
 * procedure document, and the root of a run. A role names what a document IS; adding one
 * here is how a new kind of model becomes discoverable, deliberately and once.
 */
const ROOT_SOURCES_CONTENT_ROLES: ReadonlySet<string> = new Set([
  'knowledge',
  'procedure',
  'procedure-run',
])

export function isConsoleModel(f: { path: string; frontmatter: Record<string, unknown> }): boolean {
  const parentSpecName = parentSpecNameOf(f.frontmatter)
  const role = roleOf({ path: f.path, parentSpecName })
  // `isExcludedPath` rejects a `specs` root so the engine never walks a published package. A
  // domain that keeps its own procedures under `specs/bluepriNNts/<bp>/procedures/` is not a
  // package, though, and the console's Procedures view is where those documents are drawn and
  // where their runs are folded: excluding them left every run pointing at a procedure the
  // export did not carry, so its `state` folded to null and the view said "not in this export".
  // A procedure is therefore exempt from the ignored-root rule, and only from that rule: an
  // `archive`, a `staging` or a dot-prefixed segment still hides it below.
  if (isExcludedPath(f.path) && !(role === 'procedure' && !hasHiddenSegment(f.path))) return false
  // Models of an import under the root `sources/` are evidence, as for `isModelCandidate`;
  // the declared collections below (the `sources` catalog itself) still surface.
  if (ROOT_SOURCES_CONTENT_ROLES.has(role) && isUnderRootSources(f.path)) return false
  if (ROOT_SOURCES_CONTENT_ROLES.has(role)) return true
  // A `catalog` declaration surfaces per document (each catalog doc is a model). A
  // `members`/`projection` collection is materialized by the exporter, not discovered here.
  return natureOfBlueprint(coreBlueprintKey(parentSpecName))?.structure === 'catalog'
}

/** A published-spec style version token inside a stem: `_V_<major>-<minor>-<patch>`. */
const VERSION_TOKEN_RE = /_V_\d+-\d+-\d+/i
/** Stems of the Level 0 / Level 1 specifications, exempt from the invariant (optionally versioned). */
const STRUCTURAL_STEM_RE = /^(?:iNNfo|defiNNition|defiNNe|meta-bluepriNNt)(?:_V_\d+-\d+-\d+)?$/i

/** Blueprint name of a `parent_spec` name: trimmed, without a trailing `_V_x-y-z` version. */
export function blueprintNameOf(parentSpecName: string): string {
  return parentSpecName.trim().replace(/_V_\d+-\d+-\d+$/i, '')
}

/**
 * The `_NN` invariant: the stem of a `*_NN.md` document equals `<bp>` or ends
 * with `_<bp>` (case-insensitive) and carries no `_V_<version>` token.
 * Returns `null` when the name conforms, is exempt (entrypoint, `spec_NN.md`,
 * Level 0 / Level 1 specs), is not an `_NN.md` name, or `bp` is unknown and the
 * version rule is not violated. Otherwise returns the conforming file name.
 */
export function checkNameInvariant(path: string, bp?: string): { expected: string } | null {
  const base = baseOf(path)
  const parsed = parseName(base)
  if (parsed.kind !== 'nn') return null
  const lower = base.toLowerCase()
  if (lower === ENTRYPOINT_FILENAME.toLowerCase() || lower === SPEC_FILENAME.toLowerCase())
    return null
  if (STRUCTURAL_STEM_RE.test(parsed.stem)) return null
  const hasVersion = VERSION_TOKEN_RE.test(parsed.stem)
  const stem = parsed.stem.replace(VERSION_TOKEN_RE, '')
  const blueprint = bp?.trim()
  if (!blueprint) return hasVersion ? { expected: `${stem}_NN.md` } : null
  const s = stem.toLowerCase()
  const b = blueprint.toLowerCase()
  const conforms = !hasVersion && (s === b || s.endsWith(`_${b}`))
  return conforms ? null : { expected: formatNNName(stem, blueprint) }
}

/**
 * The canonical Level 3 model id (file stem) for `id` under `blueprint`:
 * any `_V_x-y-z` token is dropped (a version lives in `knowledge_version`, never
 * in the name) and the `_<blueprint>` suffix is ensured. Idempotent, and the
 * result always satisfies `checkNameInvariant`.
 */
export function canonicalModelId(id: string, blueprint: string): string {
  const bp = blueprintNameOf(blueprint)
  const probe = `${id.trim()}_NN.md`
  const verdict = checkNameInvariant(probe, bp)
  if (!verdict) return id.trim()
  return verdict.expected.replace(/_NN\.md$/i, '')
}

/** True for any `_NN.md` document name (sidecars included); reads the basename of a path. */
export function isNNName(nameOrPath: string): boolean {
  return NN_SUFFIX_RE.test(baseOf(nameOrPath))
}

/** True for a `<file>.<ext>_sidecar_NN.md` name or path. */
export function isSidecarName(nameOrPath: string): boolean {
  return SIDECAR_PATH_RE.test(nameOrPath)
}

/** Completes a bare name, or one ending in `_NN`, into a `_NN.md` filename. */
export function ensureNNFilename(name: string): string {
  if (NN_SUFFIX_RE.test(name)) return name
  return /_NN$/i.test(name) ? `${name}.md` : `${name}_NN.md`
}
