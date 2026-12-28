/** Proposal-time evidence (D1/D2): every cited evidence resolves. */
import {
  createFsSourceResolver,
  resolveCitation,
  splitEvidence,
  loadSourceMoves,
  parseCitation,
} from '../../../index.js'
import { buildNodeDomainIndex } from '../domain-index.js'
import { resolveModelCitation } from '../model-citation.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Rejects the whole changeset on one missing or unresolved evidence. */
export async function verifyEvidence(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, resolvedChangesetPath, csDoc, recordRejection, citedModelFiles } = ctx

  // 4b. Proposal-time evidence (D1/D2): a change's evidence is written by the proposer
  // and sealed with the proposal; apply only verifies that every evidence that names an
  // artifact resolves. The literal tokens `decision` and `unknown` are not citations and
  // are accepted without resolution. One unresolved evidence rejects the whole changeset,
  // writes nothing and releases the lock â€” the same all-or-nothing shape as PROPOSAL_TAMPERED.
  const citationResolver = createFsSourceResolver(rootDir, {
    // A recorded move is the register: evidence that still spells the previous path of
    // a moved source resolves at the current one (move-source-relink).
    moves: loadSourceMoves(rootDir),
  })
  /** Files of the closed models cited as evidence, by citation, for `evidence_sha256`. */
  let citationIndex: Awaited<ReturnType<typeof buildNodeDomainIndex>> | null = null
  for (const change of csDoc.changes) {
    // A verdict is published by its changeset; its provenance is the human
    // reviewer, never an evidence citation (changeset-review-gate).
    if (change.op === 'review_gate') continue
    // D2: evidence is mandatory on every change; a changeset with a change that carries
    // none is rejected whole, naming the offending change id.
    if (!change.evidence) {
      return recordRejection(
        [
          {
            path: `changes.${change.id}.evidence`,
            message: `EVIDENCE_REQUIRED: change "${change.id}" carries no evidence`,
            code: 'EVIDENCE_REQUIRED',
          },
        ],
        change.id,
        undefined,
        false,
      )
    }
    if (change.evidence === 'decision' || change.evidence === 'unknown') continue
    let evidenceItems: string[]
    try {
      evidenceItems = splitEvidence(change.evidence)
    } catch (err) {
      return recordRejection(
        [
          {
            path: `changes.${change.id}.evidence`,
            message: err instanceof Error ? err.message : String(err),
            code: 'EVIDENCE_KEYWORD_IN_LIST',
          },
        ],
        change.id,
        undefined,
        false,
      )
    }
    for (const item of evidenceItems) {
      if (item === 'decision' || item === 'unknown') continue
      // A model is cited by its id, and only once it is closed: a closed model is a
      // frozen record, so it is a source; an open one is knowledge still changing.
      const ref = parseCitation(item)
      if (ref?.kind === 'model') {
        citationIndex ??= await buildNodeDomainIndex(rootDir)
        const cited = await resolveModelCitation(citationIndex, ref.filePath, ref.slug)
        if (!cited.ok) {
          return recordRejection(
            [
              {
                path: `changes.${change.id}.evidence`,
                message: `${cited.code}: change "${change.id}" cites "${item}", ${cited.detail}`,
                code: cited.code,
              },
            ],
            change.id,
            undefined,
            false,
          )
        }
        citedModelFiles.set(item, cited.path)
        continue
      }
      const resolved = resolveCitation(item, 'evidence', citationResolver, resolvedChangesetPath)
      if (
        !resolved.exists ||
        resolved.error === 'UNKNOWN_ANCHOR' ||
        resolved.error === 'MALFORMED'
      ) {
        return recordRejection(
          [
            {
              path: `changes.${change.id}.evidence`,
              message:
                `CITATION_UNRESOLVED: change "${change.id}" cites "${item}" ` +
                `which does not resolve (${resolved.error ?? 'NOT_FOUND'})`,
              code: 'CITATION_UNRESOLVED',
            },
          ],
          change.id,
          undefined,
          false,
        )
      }
    }
  }
}
