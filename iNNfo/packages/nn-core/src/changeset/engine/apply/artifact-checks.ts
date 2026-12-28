/** `produce_artifact` pre-checks. */
import { join, isAbsolute } from 'node:path'
import {
  isNNName,
  readChangesDir,
  isChangesetPath,
  isSidecarName,
  changesetLikeOf,
  resolveChangeFacts,
} from '../../../index.js'
import { artifactTargetProblem } from '../produce-artifact.js'
import { isInsideRoot, isSafeRelativeId } from '../path-guard.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** True when an applied `produce_artifact` already records `rel`. */
async function artifactAlreadyRecorded(rootDir: string, rel: string): Promise<boolean> {
  // Through the persistent changeset index: only new or changed files are parsed.
  for (const { name, doc } of readChangesDir(join(rootDir, 'changes'), isNNName)) {
    if (doc === null) continue
    const changeset = changesetLikeOf(`changes/${name}`, doc)
    for (const change of doc.changes) {
      if (
        change.op !== 'produce_artifact' ||
        resolveChangeFacts(change, changeset).status !== 'applied'
      )
        continue
      if (change.target.replace(/\\/g, '/') === rel) return true
    }
  }
  return false
}

/** The target is a safe, existing workspace path that is not yet recorded. */
export async function checkArtifacts(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, csDoc, rejectPhase1, rejectProposal, blockedChanges } = ctx

  // produce_artifact pre-checks: the target is a safe, existing workspace path that is
  // not a model, changeset or sidecar. A second applied record for the same path is a
  // conflict, not a second record.
  for (const change of csDoc.changes) {
    if (change.op !== 'produce_artifact') continue
    const rel = change.target.replace(/\\/g, '/')
    const segments = rel.split('/')
    if (
      !isSafeRelativeId(rel) ||
      isAbsolute(rel) ||
      segments.includes('..') ||
      !isInsideRoot(rootDir, join(rootDir, rel))
    ) {
      return rejectProposal(
        'ARTIFACT_INVALID_PATH',
        rel,
        `change "${change.id}" targets an unsafe artifact path "${change.target}"`,
        change.id,
      )
    }
    const fileName = segments[segments.length - 1] ?? ''
    if (isChangesetPath(rel) || isSidecarName(fileName) || /(^|\/)kNNowledge\//i.test(rel)) {
      return rejectProposal(
        'ARTIFACT_INVALID_PATH',
        rel,
        `change "${change.id}" targets "${rel}", which is a model, changeset or sidecar, not an artifact`,
        change.id,
      )
    }
    const artifactProblem = await artifactTargetProblem(rootDir, rel)
    if (artifactProblem) {
      return rejectPhase1(
        artifactProblem.code,
        rel,
        `change "${change.id}": ${artifactProblem.message}`,
      )
    }
    if (await artifactAlreadyRecorded(rootDir, rel)) {
      blockedChanges.set(change.id, {
        code: 'ARTIFACT_ALREADY_RECORDED',
        message: `ARTIFACT_ALREADY_RECORDED: "${rel}" already has an applied produce_artifact change`,
      })
    }
  }
}
