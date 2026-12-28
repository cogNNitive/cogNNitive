/** Execution facts (change-provenance) stamped on the applied changes. */
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import {
  isNNName,
  readChangesDir,
  canonicalUnitModelId,
  resolvedTarget,
  axisSlug,
  splitEvidence,
  slugifyHeading,
  matchesElement,
  evidencePath,
  evidencePaths,
} from '../../../index.js'
import { parseTargetAddress } from '../change-args.js'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import { buildProvenanceSnapshot, stampProvenanceAccepted } from './provenance-accept.js'
import type { ParsedKnowledge, ChangeItem } from '../../../index.js'
import type { ApplyContext } from './types.js'

/* â”€â”€ Execution facts (change-provenance) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

/** The element an address label names, by frozen slug, display name or slugified name. */
function elementByLabel(
  model: ParsedKnowledge,
  label: string,
): { slug?: string; name?: string } | undefined {
  const wanted = String(label ?? '').trim()
  if (!wanted) return undefined
  for (const [, elements] of model.elements) {
    for (const el of elements) {
      if (matchesElement(el, wanted)) return el
    }
  }
  return undefined
}

/**
 * The canonical unit address a change resolved to, read from the model AFTER the
 * mutation ran (so the frozen slug, not the address label, is stamped).
 */
function resolvedTargetForChange(
  change: ChangeItem,
  model: ParsedKnowledge,
  modelId: string,
): string | undefined {
  const { parts } = parseTargetAddress(change.target)
  switch (change.op) {
    case 'update_field': {
      // The field is the last segment; the element may contain `&`.
      const atIdx = change.target.indexOf('@')
      const remainder = atIdx !== -1 ? change.target.slice(atIdx + 1) : change.target
      const ampIdx = remainder.lastIndexOf('&')
      const elIdent = ampIdx !== -1 ? remainder.slice(0, ampIdx) : remainder
      const field = ampIdx !== -1 ? remainder.slice(ampIdx + 1) : ''
      if (!field) return undefined
      const el = elementByLabel(model, elIdent)
      return el?.slug ? resolvedTarget.field(modelId, el.slug, field) : undefined
    }
    case 'update_element_text': {
      const el = elementByLabel(model, parts[0] ?? '')
      const slug = change.resolved_slug || el?.slug || change.slug || slugifyHeading(parts[0] ?? '')
      return slug ? resolvedTarget.body(modelId, slug) : undefined
    }
    case 'add_element':
    case 'remove_element':
    case 'rename_element': {
      const el = elementByLabel(model, parts[0] ?? '')
      const slug =
        change.resolved_slug ||
        el?.slug ||
        change.slug ||
        slugifyHeading(change.name ?? parts[0] ?? '')
      return slug ? resolvedTarget.element(modelId, slug) : undefined
    }
    case 'extract_instance': {
      // The element is no longer in the source (the cut took it), so the stamped
      // address comes from the recorded extraction, not from a fresh lookup.
      const slug = change.extracted_slugs?.[0] ?? parts[0] ?? ''
      return slug ? resolvedTarget.element(modelId, slug) : undefined
    }
    case 'update_concept_text':
    case 'update_concept_field': {
      const concept = change.concept || parts[0]
      if (!concept) return undefined
      const field = change.op === 'update_concept_field' ? parts[1] : undefined
      return resolvedTarget.concept(modelId, concept, field)
    }
    case 'update_matrix_cell': {
      const [matIdent, rowLabel, colLabel] = parts
      if (!matIdent || !rowLabel || !colLabel) return undefined
      const wanted = matIdent.toLowerCase()
      const matrix = model.matrices.find(
        (m) => m.name.toLowerCase() === wanted || slugifyHeading(m.name).toLowerCase() === wanted,
      )
      if (!matrix) return undefined
      const matrixSlug = slugifyHeading(matrix.name)
      const rowSlug = axisSlug(rowLabel, elementByLabel(model, rowLabel)?.slug)
      const colSlug = axisSlug(colLabel, elementByLabel(model, colLabel)?.slug)
      return resolvedTarget.cell(modelId, matrixSlug, rowSlug, colSlug)
    }
    case 'produce_artifact':
      return resolvedTarget.artifact(change.target)
    default:
      return undefined
  }
}

/** One sha256 per evidence entry, in order; none for `decision` / `unknown` or an unreadable file. */
async function evidenceShas(
  rootDir: string,
  evidence: string | undefined,
  modelFiles: ReadonlyMap<string, string> = new Map(),
): Promise<string[] | undefined> {
  const items = splitEvidence(evidence)
  if (items.length === 0) return undefined
  const shas: string[] = []
  for (const item of items) {
    const lower = item.toLowerCase()
    if (lower === 'decision' || lower === 'unknown') return undefined
    const modelFile = modelFiles.get(item)
    const filePath = evidencePath(item) ?? item
    // An evidence path is changeset text: a file outside the domain is never read or hashed.
    if (!modelFile && (!isSafeRelativeId(filePath) || !isInsideRoot(rootDir, filePath)))
      return undefined
    try {
      const bytes = await readFile(modelFile ?? join(rootDir, filePath))
      shas.push(createHash('sha256').update(bytes).digest('hex'))
    } catch {
      return undefined
    }
  }
  return shas.length === items.length ? shas : undefined
}

/** The latest `applied_at` of any recorded changeset, or `undefined`. */
export async function latestAppliedAt(changesDir: string): Promise<string | undefined> {
  let latest: string | undefined
  // Through the persistent changeset index: only new or changed files are parsed.
  for (const { doc } of readChangesDir(changesDir, isNNName)) {
    if (doc === null) continue
    const candidates = [doc.frontmatter.applied_at, ...doc.changes.map((c) => c.applied_at)]
    for (const value of candidates) {
      if (
        typeof value === 'string' &&
        value.length > 0 &&
        (latest === undefined || value > latest)
      ) {
        latest = value
      }
    }
  }
  return latest
}

/** Writes the facts of this run; returns the produced artifacts. */
export async function stampExecutionFacts(
  ctx: ApplyContext,
  appliedAt: string,
): Promise<Array<{ path: string; sha256: string }>> {
  const { rootDir, csDoc, citedModelFiles, loadedModels } = ctx

  const evidenceMap: Record<string, string> = {}
  const producedArtifacts: Array<{ path: string; sha256: string }> = []
  const provenanceSnapshot = await buildProvenanceSnapshot(ctx)
  // Execution facts: the canonical unit address and the evidence anchors, written
  // only for changes this run applied. Apply always overwrites them, so a proposal
  // that pre-carried them cannot influence the log.
  for (const change of csDoc.changes) {
    delete change.applied_at
    delete change.batch
    if (change.status !== 'applied') {
      delete change.resolved_target
      delete change.evidence_sha256
      delete change.artifact_sha256
      delete change.provenance_accepted
      continue
    }
    if (change.op === 'accept_warnings' && provenanceSnapshot) {
      stampProvenanceAccepted(ctx, change, provenanceSnapshot, appliedAt)
    }
    const { modelSlug } = parseTargetAddress(change.target)
    if (change.op === 'produce_artifact') {
      const artifactRel = resolvedTarget.artifact(change.target)
      change.resolved_target = artifactRel
      try {
        const bytes = await readFile(join(rootDir, artifactRel))
        const sha256 = createHash('sha256').update(bytes).digest('hex')
        change.artifact_sha256 = sha256
        producedArtifacts.push({ path: artifactRel, sha256 })
      } catch {
        delete change.artifact_sha256
      }
    }
    const entry = loadedModels.get(modelSlug.toLowerCase())
    if (entry) {
      const target = resolvedTargetForChange(
        change,
        entry.model,
        canonicalUnitModelId(entry.modelSlug || modelSlug),
      )
      if (target) change.resolved_target = target
      else delete change.resolved_target
    }
    const shas = await evidenceShas(rootDir, change.evidence, citedModelFiles)
    if (shas) {
      change.evidence_sha256 = shas
      evidencePaths(change.evidence)?.forEach((path, i) => {
        evidenceMap[path] ??= shas[i]!
      })
    } else delete change.evidence_sha256
  }
  if (Object.keys(evidenceMap).length > 0) csDoc.frontmatter.evidence_sha256 = evidenceMap
  else delete csDoc.frontmatter.evidence_sha256

  return producedArtifacts
}
