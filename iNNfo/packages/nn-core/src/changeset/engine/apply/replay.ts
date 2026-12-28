/** Idempotent replay of an already applied changeset. */
import { readFile } from 'node:fs/promises'
import { parseKnowledge } from '../../../index.js'
import { findKnowledgeFile } from '../spec.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** An applied changeset performs no mutation again. */
export async function checkReplay(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, relChangesetPath, csDoc } = ctx

  // 4. Idempotent replay check
  if (csDoc.frontmatter.status === 'applied' || csDoc.frontmatter.status === 'partially_applied') {
    const recordedModels = csDoc.frontmatter.models ?? {}
    let allMatch = Object.keys(recordedModels).length > 0
    for (const [modelSlug, transition] of Object.entries(recordedModels)) {
      let modelFile: string | null = null
      try {
        modelFile = await findKnowledgeFile(rootDir, modelSlug)
      } catch {
        allMatch = false
        break
      }
      if (!modelFile) {
        allMatch = false
        break
      }
      try {
        const liveRaw = await readFile(modelFile, 'utf-8')
        const liveModel = parseKnowledge(liveRaw)
        const liveVersion = String(
          liveModel.frontmatter.knowledge_version ?? liveModel.frontmatter.blueprint_version ?? '',
        )
        if (liveVersion !== transition.result_version) {
          allMatch = false
          break
        }
      } catch {
        allMatch = false
        break
      }
    }

    const csStatus = csDoc.frontmatter.status
    if (allMatch) {
      return {
        success: true,
        changesetPath: relChangesetPath,
        status: csStatus,
        models: recordedModels,
        appliedCount: 0,
        conflictedCount: csDoc.changes.filter((c) => c.status === 'conflict').length,
        warnings: [
          {
            path: '',
            message: 'Idempotent replay: changeset already applied with matching model versions',
          },
        ],
      }
    } else {
      return {
        success: true,
        changesetPath: relChangesetPath,
        status: csStatus,
        models: recordedModels,
        appliedCount: 0,
        conflictedCount: csDoc.changes.filter((c) => c.status === 'conflict').length,
        warnings: [{ path: '', message: 'Changeset already applied; no mutations performed' }],
      }
    }
  }
}
