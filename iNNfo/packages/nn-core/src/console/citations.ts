/**
 * Pure citation resolution and origin classification logic.
 */
import {
  parseCsvTable,
  parseFrontmatter,
  parseCitation,
  resolveHeadingSection,
  resolveUnit,
  extractHeadings,
} from '../index.js'
import { assertNever } from '../assertNever.js'
import type { SourceResolver, ResolvedUnit, SourceRef, HeadingInfo } from '../index.js'

/** Hard cap on a returned excerpt's character length. */
export const EXCERPT_CHAR_CAP = 500

/** Origin classification for a resolved citation. */
export type CitationOrigin = 'agent' | 'human' | 'document'

/** The `concept` half of a `## NN Change: <id>` heading of a changeset. */
export const CHANGE_CONCEPT = 'NN Change'

/** Known agent author ids, including the generic `agent` default that changesets use. */
export const KNOWN_AGENT_TOOL_IDS: readonly string[] = [
  'agent',
  'ClaudeCode',
  'OpenCode',
  'Antigravity',
]

export interface ResolvedCitation {
  path: string
  /** Workspace-relative path of the original file, for an "Open original" link. */
  href?: string
  anchor?: string
  exists: boolean
  field: string
  origin: CitationOrigin
  author?: string
  excerpt?: string
  truncated?: boolean
  sha256?: string
  /** Derivative hash of a normalized source's companion media (`media_sha256`). */
  media_sha256?: string
  version?: string
  /** The applied change the citation derives from (evidence index / target lookup). */
  changeId?: string
  /**
   * The path the citation names, when a recorded `move_source` chain resolved it at
   * another one (move-source-relink). `path` then carries the current location.
   */
  movedFrom?: string
  error?: 'MALFORMED' | 'DANGLING_FILE' | 'UNKNOWN_ANCHOR' | 'ELEMENT_NOT_FOUND' | 'MODEL_NOT_FOUND'
}

/**
 * Normalise a tool-id string for comparison against `KNOWN_AGENT_TOOL_IDS`.
 */
export function normalizeToolId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export const NORMALIZED_KNOWN_AGENT_TOOL_IDS = new Set(KNOWN_AGENT_TOOL_IDS.map(normalizeToolId))

/**
 * Walk from the target heading up through its structural ancestors looking for an enclosing NN Change block.
 */
export function findEnclosingChangeBlock(
  headings: HeadingInfo[],
  idx: number,
): HeadingInfo | undefined {
  const isChange = (h: HeadingInfo): boolean =>
    h.concept?.trim().toLowerCase() === CHANGE_CONCEPT.toLowerCase()

  if (isChange(headings[idx])) return headings[idx]

  let level = headings[idx].level
  for (let j = idx - 1; j >= 0; j--) {
    if (headings[j].level < level) {
      if (isChange(headings[j])) return headings[j]
      level = headings[j].level
    }
  }
  return undefined
}

/**
 * Read the `author::` line from an NN Change block and classify its origin:
 * a known agent tool id is `agent`, any other value is `human`. Missing or `_`
 * authors are `agent` with the literal author `"unknown"`.
 */
export function readChangeAuthor(
  content: string,
  changeHeading: HeadingInfo,
): { origin: CitationOrigin; author: string } {
  const lines = content.split('\n')
  let endLine = lines.length
  for (let i = changeHeading.line + 1; i < lines.length; i++) {
    if (/^#{1,6}\s/.test(lines[i])) {
      endLine = i
      break
    }
  }

  const authorLineRe = /^\s*author\s*::\s*(.*?)\s*$/i
  let value = ''
  for (let i = changeHeading.line + 1; i < endLine; i++) {
    const match = lines[i].match(authorLineRe)
    if (match) {
      value = (match[1] ?? '').trim()
      break
    }
  }

  if (!value || value === '_') {
    return { origin: 'agent', author: 'unknown' }
  }
  if (NORMALIZED_KNOWN_AGENT_TOOL_IDS.has(normalizeToolId(value))) {
    return { origin: 'agent', author: value }
  }
  return { origin: 'human', author: value }
}

/**
 * Classify citation from frontmatter metadata. A file-level flag never decides
 * the origin: every non-change anchor is a plain `document`.
 */
export function classifyFromFrontmatter(
  _fm: {
    source_type?: string
    author?: string
  } | null,
): { origin: CitationOrigin; author?: string } {
  return { origin: 'document' }
}

/** Matches the heading a citation addresses: header units also pin the level. */
function headingMatcher(ref: SourceRef): (h: HeadingInfo) => boolean {
  const unit = ref.unit
  if (!unit) return (h) => h.slug === ref.slug
  switch (unit.kind) {
    case 'header':
      return (h) => h.slug === ref.slug && h.level === unit.level
    case 'row':
    case 'pointer':
      return (h) => h.slug === ref.slug
    case 'element':
      return (h) => h.slug === ref.slug || h.element === unit.slug
    case 'matrix':
      return (h) => h.slug === ref.slug || h.slug === unit.matrixSlug
    default:
      return assertNever(unit, 'knowledge unit kind')
  }
}

/** The anchor reported for a citation: heading slug, CSV row id, or JSON Pointer. */
function anchorOf(ref: SourceRef): string | undefined {
  const unit = ref.unit
  if (!unit) return ref.slug
  switch (unit.kind) {
    case 'header':
      return ref.slug
    case 'row':
      return ref.slug ?? unit.id
    case 'pointer':
      return unit.pointer
    case 'element':
      return ref.slug ?? unit.slug
    case 'matrix':
      return ref.slug ?? unit.matrixSlug
    default:
      return assertNever(unit, 'knowledge unit kind')
  }
}

/**
 * Classify a citation origin from the `## NN Change:` block a citation anchors to,
 * or a plain `document` for every other anchor.
 */
export function classifyOrigin(
  content: string,
  fm: { source_type?: string; author?: string } | null,
  ref: SourceRef,
): { origin: CitationOrigin; author?: string } {
  if (ref.slug) {
    const headings = extractHeadings(content)
    const idx = headings.findIndex(headingMatcher(ref))

    if (idx !== -1) {
      const changeHeading = findEnclosingChangeBlock(headings, idx)
      if (changeHeading) return readChangeAuthor(content, changeHeading)
    }
  }

  return classifyFromFrontmatter(fm)
}

export function capExcerpt(text: string): { text: string; truncated: boolean } {
  if (text.length <= EXCERPT_CHAR_CAP) return { text, truncated: false }
  return { text: text.slice(0, EXCERPT_CHAR_CAP), truncated: true }
}

export function extractExcerpt(
  content: string,
  unit: ResolvedUnit,
): { text: string; truncated: boolean } {
  const lines = content.split('\n')
  switch (unit.kind) {
    case 'section':
      return capExcerpt(lines.slice(unit.startLine, unit.endLine).join('\n'))
    case 'field':
      return capExcerpt(unit.lines.map((i) => lines[i]).join('\n'))
    case 'cell':
      return capExcerpt(String(unit.value))
    case 'row': {
      const row = parseCsvTable(content).rows[unit.index]
      return capExcerpt(row ? row.join(',') : '')
    }
    case 'pointer':
      return capExcerpt(typeof unit.value === 'string' ? unit.value : JSON.stringify(unit.value))
    default:
      return assertNever(unit, 'resolved unit kind')
  }
}

/**
 * Resolve a single citation string using an injected SourceResolver.
 */
export function resolveCitation(
  raw: string,
  field: string,
  resolver: SourceResolver,
  modelPath: string = '',
): ResolvedCitation {
  const ref = parseCitation(raw)
  if (!ref) {
    return { path: raw, exists: false, field, origin: 'document', error: 'MALFORMED' }
  }

  const anchor = anchorOf(ref)
  const resolved = resolver(ref.filePath, modelPath)
  if (!resolved || !resolved.exists) {
    return {
      path: ref.filePath,
      anchor,
      exists: false,
      field,
      origin: 'document',
      error: 'DANGLING_FILE',
    }
  }
  // A recorded `move_source` resolved this citation at another path: report where the
  // file is now, and name the path the citation still carries.
  const currentPath = resolved.movedTo ?? ref.filePath
  const moved = currentPath !== ref.filePath ? { movedFrom: ref.filePath } : {}

  const content = resolved.content
  if (!content) {
    return {
      path: currentPath,
      href: currentPath,
      anchor,
      exists: true,
      field,
      origin: 'document',
      ...moved,
    }
  }

  const fm = parseFrontmatter(content) as {
    sha256?: string
    media_sha256?: string
    version?: string
    knowledge_version?: string
    source_type?: string
    author?: string
  } | null
  const sha256 = fm?.sha256
  const mediaSha256 = fm?.media_sha256
  const version = fm?.version ?? fm?.knowledge_version

  let excerpt: { text: string; truncated: boolean } | undefined
  if (ref.unit) {
    const unitResult = resolveUnit(content, ref)
    if (!unitResult) {
      const fmOnly = classifyFromFrontmatter(fm)
      return {
        path: currentPath,
        anchor,
        exists: true,
        field,
        origin: fmOnly.origin,
        ...(fmOnly.author ? { author: fmOnly.author } : {}),
        ...moved,
        error: 'UNKNOWN_ANCHOR',
      }
    }
    excerpt = extractExcerpt(content, unitResult)
  } else if (ref.slug) {
    const section = resolveHeadingSection(content, ref.slug)
    if (!section) {
      const fmOnly = classifyFromFrontmatter(fm)
      return {
        path: currentPath,
        anchor,
        exists: true,
        field,
        origin: fmOnly.origin,
        ...(fmOnly.author ? { author: fmOnly.author } : {}),
        ...moved,
        error: 'UNKNOWN_ANCHOR',
      }
    }
    const lines = content.split('\n')
    excerpt = capExcerpt(lines.slice(section.startLine, section.endLine).join('\n'))
  }

  const classified = classifyOrigin(content, fm, ref)

  return {
    path: currentPath,
    href: currentPath,
    anchor,
    exists: true,
    field,
    origin: classified.origin,
    ...(classified.author ? { author: classified.author } : {}),
    ...moved,
    ...(excerpt
      ? { excerpt: excerpt.text, ...(excerpt.truncated ? { truncated: true } : {}) }
      : {}),
    ...(sha256 ? { sha256 } : {}),
    ...(mediaSha256 ? { media_sha256: mediaSha256 } : {}),
    ...(version ? { version } : {}),
  }
}

/**
 * Host-supplied callback that says where a cited path is: whether the file exists and,
 * when a recorded `move_source` chain relocated it, the path it lives at now. It never
 * reads the file, so locating a citation costs a stat however large the source is.
 */
export type SourceLocator = (
  refPath: string,
  referringPath?: string,
) => { exists: boolean; movedTo?: string }

/**
 * Locate a single citation string with an injected SourceLocator: path, anchor and
 * existence only. The console summary carries no source content, so no excerpt, hash or
 * version is read; the anchor is not checked against the file (a reader resolves it on
 * demand, e.g. with `resolve_sources`).
 */
export function locateCitation(
  raw: string,
  field: string,
  locator: SourceLocator,
  modelPath: string = '',
): ResolvedCitation {
  const ref = parseCitation(raw)
  if (!ref) {
    return { path: raw, exists: false, field, origin: 'document', error: 'MALFORMED' }
  }
  const anchor = anchorOf(ref)
  const located = locator(ref.filePath, modelPath)
  if (!located.exists) {
    return {
      path: ref.filePath,
      anchor,
      exists: false,
      field,
      origin: 'document',
      error: 'DANGLING_FILE',
    }
  }
  const currentPath = located.movedTo ?? ref.filePath
  return {
    path: currentPath,
    href: currentPath,
    anchor,
    exists: true,
    field,
    origin: 'document',
    ...(currentPath !== ref.filePath ? { movedFrom: ref.filePath } : {}),
  }
}

/**
 * Locate a change's `evidence` for display. The literal tokens `decision` and
 * `unknown` are not files: they yield the same minimal entries as
 * `resolveEvidenceCitation`.
 */
export function locateEvidenceCitation(
  evidence: string,
  locator: SourceLocator,
  basePath: string = '',
): ResolvedCitation {
  const ev = String(evidence ?? '').trim()
  if (ev === 'decision') {
    return { path: 'decision', exists: true, field: 'evidence', origin: 'human' }
  }
  if (ev === 'unknown') {
    return { path: 'unknown', exists: true, field: 'evidence', origin: 'document' }
  }
  return locateCitation(ev, 'evidence', locator, basePath)
}

/**
 * Resolve a change's `evidence` into a citation entry for display. The literal tokens
 * `decision` (a human decision with no artifact) and `unknown` (an untraceable origin)
 * are not files: they yield a minimal, honest entry instead of a dangling citation.
 */
export function resolveEvidenceCitation(
  evidence: string,
  resolver: SourceResolver,
  basePath: string = '',
): ResolvedCitation {
  const ev = String(evidence ?? '').trim()
  if (ev === 'decision') {
    return { path: 'decision', exists: true, field: 'evidence', origin: 'human' }
  }
  if (ev === 'unknown') {
    return { path: 'unknown', exists: true, field: 'evidence', origin: 'document' }
  }
  return resolveCitation(ev, 'evidence', resolver, basePath)
}

/**
 * Groups an array of ResolvedCitation by field name, omitting the `field` property from each entry.
 */
export function groupCitationsByField(
  citations: ResolvedCitation[],
): Record<string, Omit<ResolvedCitation, 'field'>[]> {
  const grouped: Record<string, Omit<ResolvedCitation, 'field'>[]> = {}
  for (const c of citations) {
    const fieldName = c.field || 'sources'
    if (!grouped[fieldName]) {
      grouped[fieldName] = []
    }
    const { field: _, ...rest } = c
    grouped[fieldName].push(rest)
  }
  return grouped
}

/**
 * Determines which fields in an element carry citations: a schema field declared
 * `type:: citation`, plus — transitionally, until the corpus rebuild (S5b.4) —
 * a field literally named `sources`/`source`, which the validator still resolves
 * and S5a.3 reports as banned.
 */
export function citationFieldsFor(
  conceptName: string,
  fields: Record<string, unknown>,
  schema?: any,
): string[] {
  const result = new Set<string>()
  for (const fieldName of Object.keys(fields)) {
    const lower = fieldName.toLowerCase()
    if (lower === 'sources' || lower === 'source') result.add(fieldName)
  }

  if (schema) {
    const schemaFields: any[] = Array.isArray(schema.fields)
      ? schema.fields
      : typeof schema.fields === 'object' && schema.fields !== null
        ? Object.values(schema.fields).flat()
        : []

    for (const sf of schemaFields) {
      if (
        sf &&
        sf.concept === conceptName &&
        sf.type === 'citation' &&
        fields[sf.name] !== undefined
      ) {
        result.add(sf.name)
      }
    }
  }

  return Array.from(result)
}
