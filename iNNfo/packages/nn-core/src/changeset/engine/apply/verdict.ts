/** Gates on the recorded status and on the verdict policy of the proposal. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  verifyProposalSha,
  reviewGateProblems,
  reviewGateProvenanceProblems,
  CONSOLE_SECRET_FILE,
  claimsConsoleOrigin,
  verifyConsoleChangesetProvenance,
  acceptWarningsProblems,
  versionFactProblems,
} from '../../../index.js'
import { resolveReviewOrigins, isDelegatedVerdictOrigin } from './review-origins.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** A withdrawn, superseded or finally rejected changeset is never applied. */
export async function checkRecordedStatus(
  ctx: ApplyContext,
): Promise<ApplyChangeResult | undefined> {
  const { relChangesetPath, csDoc } = ctx

  if (csDoc.frontmatter.status === 'withdrawn' || csDoc.frontmatter.status === 'superseded') {
    const code =
      csDoc.frontmatter.status === 'withdrawn' ? 'CHANGESET_WITHDRAWN' : 'CHANGESET_SUPERSEDED'
    const detail =
      csDoc.frontmatter.resolution ??
      (csDoc.frontmatter.superseded_by
        ? `Superseded by ${csDoc.frontmatter.superseded_by}`
        : `The changeset is ${csDoc.frontmatter.status}`)
    return {
      success: false,
      changesetPath: relChangesetPath,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors: [{ path: relChangesetPath, message: `${code}: ${detail}`, code }],
    }
  }

  // A rejected changeset with unchanged content is final: its recorded reason is returned.
  // An edited one (seal mismatch or removed) re-enters apply and is re-sealed below,
  // like a `conflict` re-proposal.
  const wasRejected = csDoc.frontmatter.status === 'rejected'
  if (wasRejected && csDoc.frontmatter.proposal_sha && verifyProposalSha(csDoc)) {
    const recorded = csDoc.frontmatter.resolution ?? 'The changeset was rejected'
    return {
      success: false,
      changesetPath: relChangesetPath,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors: [
        {
          path: relChangesetPath,
          message: `CHANGESET_REJECTED: ${recorded}`,
          code: 'CHANGESET_REJECTED',
        },
      ],
    }
  }
}

/** Verdict policy (changeset-review-gate) and console seal. */
export async function checkVerdictPolicy(
  ctx: ApplyContext,
): Promise<ApplyChangeResult | undefined> {
  const { rootDir, relChangesetPath, csDoc, recordRejection } = ctx

  // 2b. Verdict policy (changeset-review-gate): the shape of every `review_gate`
  // change, then the human provenance of the file. Both are intrinsic to the
  // proposal, so they are persisted as rejected and write nothing.
  const gateShapeProblems = csDoc.changes.flatMap(reviewGateProblems)
  if (gateShapeProblems.length > 0) {
    return recordRejection(
      gateShapeProblems.map((message) => ({
        path: relChangesetPath,
        message,
        code: message.split(':')[0],
      })),
    )
  }
  const acceptShapeProblems = [
    ...csDoc.changes.flatMap(acceptWarningsProblems),
    ...csDoc.changes.flatMap(versionFactProblems),
  ]
  if (acceptShapeProblems.length > 0) {
    return recordRejection(
      acceptShapeProblems.map((message) => ({
        path: relChangesetPath,
        message,
        code: 'INVALID_OPERATION',
      })),
    )
  }
  const allowedOrigins = await resolveReviewOrigins(rootDir, csDoc.changes)
  const governanceProblems = reviewGateProvenanceProblems(csDoc.changes, csDoc.frontmatter, {
    allowedOrigins,
  })
  if (governanceProblems.length > 0) {
    return recordRejection(
      governanceProblems.map((message) => ({
        path: relChangesetPath,
        message,
        code: message.split(':')[0],
      })),
    )
  }

  // U2-1: Any changeset claiming human/console origin MUST carry a valid HMAC seal under
  // `.cognnitive/console-secret` before it can be sealed, replayed, or applied. A verdict
  // from a delegated origin the domain accepts cannot carry that seal and passed the
  // allowlist above instead.
  if (claimsConsoleOrigin(csDoc) && !(await isDelegatedVerdictOrigin(rootDir, csDoc))) {
    const consoleSecret = await readFile(join(rootDir, CONSOLE_SECRET_FILE), 'utf-8').catch(
      () => undefined,
    )
    const consoleVerdict = verifyConsoleChangesetProvenance(csDoc, relChangesetPath, {
      secret: consoleSecret,
    })
    if (consoleVerdict.status !== 'not_applicable' && consoleVerdict.status !== 'verified') {
      return recordRejection([
        {
          path: relChangesetPath,
          message: consoleVerdict.message,
          code: consoleVerdict.code,
        },
      ])
    }
  }
}
