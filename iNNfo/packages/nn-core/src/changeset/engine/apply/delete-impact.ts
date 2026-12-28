/** The workspace models a delete-impact analysis reads. */
import { readdir } from 'node:fs/promises'
import { basename, join, relative } from 'node:path'
import { isExcludedPath, isNNName, displayStem } from '../../../index.js'
import { loadKnowledge } from '../knowledge-io.js'
import { DEFAULT_WORKSPACE_IGNORE } from '../validate.js'
import type { ParsedKnowledge } from '../../../index.js'
import type { ApplyContext } from './types.js'

async function findAllWorkspaceModelFiles(
  dir: string,
  ignore: Set<string>,
  rootDir: string,
): Promise<string[]> {
  const results: string[] = []
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const lowerDir = entry.name.toLowerCase()
      if (
        entry.name.startsWith('.') ||
        ignore.has(lowerDir) ||
        lowerDir === 'changes' ||
        lowerDir === 'archive'
      )
        continue
      const sub = await findAllWorkspaceModelFiles(join(dir, entry.name), ignore, rootDir)
      results.push(...sub)
    } else if (
      entry.isFile() &&
      isNNName(entry.name) &&
      entry.name.toLowerCase() !== 'index.md' &&
      !entry.name.endsWith('_changes_NN.md')
    ) {
      // Only `_NN.md` files can carry model references. Without this the
      // pre-check reads non-model markdown (session transcripts under
      // `conversations/`, notes, docs) and reports phantom
      // "missing level/parent_spec" errors (issue #110). Deliberately a
      // name-only check: reading+parsing every candidate's frontmatter here
      // cost seconds on large trees and tripped the test timeout.
      const filePath = join(dir, entry.name)
      const relPath = relative(rootDir, filePath).split('\\').join('/')
      if (
        isExcludedPath(relPath) ||
        relPath.startsWith('changes/') ||
        relPath.includes('/archive/') ||
        relPath.startsWith('archive/')
      )
        continue
      results.push(filePath)
    }
  }
  return results
}

/** The loaded models plus, for a removal, every readable peer. */
export async function collectWorkspaceModels(ctx: ApplyContext): Promise<undefined> {
  const { rootDir, csDoc, blockedChanges, loadedModels } = ctx

  // Load workspace models (for delete impact analysis)
  const workspaceModels = new Map<string, ParsedKnowledge>()
  for (const [, v] of loadedModels) {
    workspaceModels.set(v.modelSlug, v.model)
    if (v.model.frontmatter.knowledge_slug) {
      workspaceModels.set(v.model.frontmatter.knowledge_slug.toLowerCase(), v.model)
    }
  }
  if (csDoc.changes.some((c) => c.op === 'remove_element')) {
    const allFiles = await findAllWorkspaceModelFiles(rootDir, DEFAULT_WORKSPACE_IGNORE, rootDir)
    // A discovered candidate that cannot be read is named, never dropped: the
    // delete impact of a removal is only complete over the peers that were actually
    // scanned, so an unreadable candidate blocks the batch's removals instead of
    // letting them apply against the peers that happened to load (cross-review-sol C3).
    const unreadableCandidates: Array<{ path: string; detail: string }> = []
    for (const f of allFiles) {
      const fStem = displayStem(basename(f)).toLowerCase()
      if (workspaceModels.has(fStem)) continue
      try {
        const m = await loadKnowledge(f)
        workspaceModels.set(fStem, m)
        if (m.frontmatter.knowledge_slug) {
          workspaceModels.set(m.frontmatter.knowledge_slug.toLowerCase(), m)
        }
      } catch (err) {
        unreadableCandidates.push({
          path: relative(rootDir, f).split('\\').join('/'),
          detail: err instanceof Error ? err.message : String(err),
        })
      }
    }
    if (unreadableCandidates.length > 0) {
      const named = unreadableCandidates.map((c) => `"${c.path}" (${c.detail})`).join(', ')
      const candidate =
        unreadableCandidates.length === 1 ? 'a discovered candidate' : 'discovered candidates'
      for (const change of csDoc.changes) {
        if (change.op !== 'remove_element' || blockedChanges.has(change.id)) continue
        blockedChanges.set(change.id, {
          code: 'DELETE_IMPACT_INCOMPLETE',
          message:
            `DELETE_IMPACT_INCOMPLETE: the incoming references to "${change.target}" could not be ` +
            `scanned because ${candidate} could not be read: ${named}. The remove_element was not applied`,
        })
      }
    }
  }
  ctx.workspaceModels = workspaceModels
}
