/** The verdict origins a domain accepts (`review_origins` cascade key). */
import { relative, isAbsolute } from 'node:path'
import { findKnowledgeFile } from '../spec.js'
import { parseTargetAddress } from '../change-args.js'
import { resolveEffective } from '../resolve-effective.js'
import type { ChangesetDocument, ChangeItem } from '../../../index.js'

/** The cascade key a domain declares its accepted verdict origins under. */
export const REVIEW_ORIGINS_KEY = 'review_origins'

/** A cascade value as a list of origins: a list, or a `[a, b]` / `a, b` field string. */
function originList(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return undefined
  const inner = value.trim().replace(/^\[/, '').replace(/\]$/, '')
  return inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''))
}

/**
 * The verdict origins accepted at EVERY review_gate target of a changeset, resolved
 * through the `review_origins` cascade key at each target model. `undefined` (the
 * console only, in nn-core) when there is no verdict, a target cannot be located or
 * resolved, or a target leaves the key unset: an unknown policy never widens access.
 */
export async function resolveReviewOrigins(
  rootDir: string,
  changes: readonly ChangeItem[],
): Promise<string[] | undefined> {
  const targets = changes.filter((c) => c.op === 'review_gate')
  if (targets.length === 0) return undefined
  let common: string[] | undefined
  for (const change of targets) {
    try {
      const { modelSlug } = parseTargetAddress(change.target)
      const file = await findKnowledgeFile(rootDir, modelSlug)
      if (!file) return undefined
      const path = (isAbsolute(file) ? relative(rootDir, file) : file).replace(/\\/g, '/')
      const r = await resolveEffective(rootDir, {
        path,
        key: REVIEW_ORIGINS_KEY,
        strategy: 'override',
      })
      if (!r.ok || !r.present) return undefined
      const list = originList(r.value)
      if (!list || !list.every((o): o is string => typeof o === 'string' && o.trim() !== ''))
        return undefined
      const here = list.map((o) => o.trim())
      common = common ? common.filter((o) => here.includes(o)) : here
    } catch {
      return undefined
    }
  }
  return common
}

/**
 * Whether a changeset is a verdict from a delegated origin the domain accepts at every
 * review_gate target: an origin other than the console that `review_origins` lists.
 * Only the console can seal a changeset, so such a verdict is exempt from the console
 * seal check; the domain's allowlist is what admits it. A console origin (any casing)
 * is never delegated, and without a verdict or a policy nothing is exempt.
 */
export async function isDelegatedVerdictOrigin(
  rootDir: string,
  doc: ChangesetDocument,
): Promise<boolean> {
  const origin = typeof doc.frontmatter?.origin === 'string' ? doc.frontmatter.origin.trim() : ''
  if (origin === '' || origin.toLowerCase() === 'console') return false
  const allowed = await resolveReviewOrigins(rootDir, doc.changes)
  return allowed?.includes(origin) ?? false
}
