import type { ChangeItem } from './types.js'

/**
 * Gate declarations are owned by the Level-2 bluepriNNt of the target model
 * (changeset-review-gate "Gates are declared by the bluepriNNt"). nn-core holds no
 * gate name: it only checks a change against the declaration it is handed.
 */

/** The target unit a declared gate accepts: a bare model id or an element address. */
export type GateTargetUnit = 'model' | 'element'

export const GATE_UNDECLARED = 'GATE_UNDECLARED'
export const GATE_TARGET_INVALID = 'GATE_TARGET_INVALID'

export interface GateDeclaration {
  gate: string
  unit: GateTargetUnit
}

function isGateUnit(value: unknown): value is GateTargetUnit {
  return value === 'model' || value === 'element'
}

/** The raw `gates` frontmatter map of a bluepriNNt, or an empty one. */
function declarationMap(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  return raw as Record<string, unknown>
}

/**
 * Normalizes a bluepriNNt `gates` frontmatter declaration
 * (`gates: { <gate>: model|element }`) into its usable entries. Entries with an
 * unknown unit are dropped here and reported by `gateDeclarationProblems`.
 */
export function parseGateDeclarations(raw: unknown): GateDeclaration[] {
  const out: GateDeclaration[] = []
  for (const [gate, unit] of Object.entries(declarationMap(raw))) {
    if (gate.trim() === '' || !isGateUnit(unit)) continue
    out.push({ gate, unit })
  }
  return out
}

/**
 * Problems of one `review_gate` change against the declaration of the target's
 * bluepriNNt, as coded human-readable messages naming the change id. An empty list
 * means the change is declared and aimed at an accepted target unit.
 *
 * `GATE_UNDECLARED`: the blueprint declares no such gate.
 * `GATE_TARGET_INVALID`: the gate exists but not for this target unit.
 */
export function gateDeclarationProblems(change: ChangeItem, rawDeclarations: unknown): string[] {
  if (change.op !== 'review_gate') return []
  const id = change.id
  const name = typeof change.gate === 'string' ? change.gate.trim() : ''
  const declarations = declarationMap(rawDeclarations)

  const declared = name !== '' && Object.prototype.hasOwnProperty.call(declarations, name)
  if (!declared) {
    return [
      `${GATE_UNDECLARED}: change "${id}": the bluepriNNt of "${change.target}" declares no gate "${name}"`,
    ]
  }

  const unit = declarations[name]
  if (!isGateUnit(unit)) {
    return [
      `${GATE_TARGET_INVALID}: change "${id}": gate "${name}" declares an unknown unit (expected "model" or "element")`,
    ]
  }

  const isElementTarget = change.target.includes('@')
  if (unit === 'element' && !isElementTarget) {
    return [
      `${GATE_TARGET_INVALID}: change "${id}": gate "${name}" accepts an element target (<model>@<element>), not the model "${change.target}"`,
    ]
  }
  if (unit === 'model' && isElementTarget) {
    return [
      `${GATE_TARGET_INVALID}: change "${id}": gate "${name}" accepts a model target, not the element address "${change.target}"`,
    ]
  }

  return []
}

export const GATE_NOT_HUMAN = 'GATE_NOT_HUMAN'
export const GATE_ORIGIN_NOT_ALLOWED = 'GATE_ORIGIN_NOT_ALLOWED'
export const GATE_REVIEWER_REQUIRED = 'GATE_REVIEWER_REQUIRED'

/** The default pseudonym a console may prefill; it names nobody, so it is not a reviewer (Q9). */
const DEFAULT_REVIEWER = 'reviewer'

/** The origin every domain accepts, and the only one when the domain declares none. */
export const CONSOLE_ORIGIN = 'console'

export interface GatesetProvenance {
  author_kind?: unknown
  origin?: unknown
  reviewer?: unknown
  [key: string]: unknown
}

/**
 * Which changeset origins a domain accepts a verdict from. The caller resolves it (in
 * nn-mcp, the `review_origins` key of the Universal Parameter Cascade); nn-core never
 * reads a bluepriNNt or a cascade itself.
 */
export interface ReviewGatePolicy {
  allowedOrigins?: unknown
}

/**
 * The origins a policy accepts. Fail safe: a missing, empty or malformed list (any
 * entry that is not a non-empty string) accepts the console only.
 */
export function allowedReviewOrigins(policy: ReviewGatePolicy | undefined): string[] {
  const raw = policy?.allowedOrigins
  if (!Array.isArray(raw) || raw.length === 0) return [CONSOLE_ORIGIN]
  const origins: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string' || entry.trim() === '') return [CONSOLE_ORIGIN]
    origins.push(entry.trim())
  }
  return origins
}

/**
 * Problems with the provenance of a changeset that carries `review_gate` changes
 * (changeset-review-gate "Applying a verdict requires a human changeset from an
 * accepted origin"). The decision applies to the changeset as a whole: a mixed agent
 * changeset is refused even when it also carries ordinary content changes. The
 * reviewed content itself is pinned by `reviewed_hash` (`reviewGateProblems`).
 *
 * `GATE_NOT_HUMAN`: `author_kind` is not `human`, whatever the origin.
 * `GATE_ORIGIN_NOT_ALLOWED`: `origin` is not one of the policy's accepted origins
 *   (the console only, without a policy).
 * `GATE_REVIEWER_REQUIRED`: `reviewer` is empty, missing, or the default pseudonym. A
 *   verdict from any origin other than the console names the human as
 *   `<origin>:<name>`, and that name is held to the same rule.
 */
export function reviewGateProvenanceProblems(
  changes: readonly ChangeItem[],
  frontmatter: GatesetProvenance,
  policy?: ReviewGatePolicy,
): string[] {
  return changes.some((c) => c.op === 'review_gate')
    ? humanProvenanceProblems('a changeset with a review_gate', frontmatter, policy)
    : []
}

/**
 * Why a changeset does not carry the provenance of a person, or an empty list when it does.
 * `what` names the thing that needs one, for the message.
 */
export function humanProvenanceProblems(
  what: string,
  frontmatter: GatesetProvenance,
  policy?: ReviewGatePolicy,
): string[] {
  const problems: string[] = []
  const authorKind =
    typeof frontmatter.author_kind === 'string' ? frontmatter.author_kind.trim() : ''
  const origin = typeof frontmatter.origin === 'string' ? frontmatter.origin.trim() : ''
  if (authorKind !== 'human') {
    problems.push(
      `${GATE_NOT_HUMAN}: ${what} must be authored by a human ` +
        `(author_kind: human); got author_kind: "${authorKind}"`,
    )
  }

  const allowed = allowedReviewOrigins(policy)
  if (!allowed.includes(origin)) {
    problems.push(
      `${GATE_ORIGIN_NOT_ALLOWED}: the domain accepts ${what} only from ` +
        `${allowed.map((o) => `"${o}"`).join(', ')}; got origin: "${origin}"`,
    )
  }

  const reviewer = typeof frontmatter.reviewer === 'string' ? frontmatter.reviewer.trim() : ''
  if (reviewer === '' || reviewer.toLowerCase() === DEFAULT_REVIEWER) {
    problems.push(
      `${GATE_REVIEWER_REQUIRED}: ${what} must name a reviewer (a person, not the default "${DEFAULT_REVIEWER}")`,
    )
  } else if (origin !== CONSOLE_ORIGIN && allowed.includes(origin)) {
    // The prefix is stripped BEFORE the pseudonym check: comparing the whole string
    // would let `chat:reviewer` through.
    const prefix = `${origin}:`
    const named = reviewer.startsWith(prefix) ? reviewer.slice(prefix.length).trim() : null
    if (named === null || named === '' || named.toLowerCase() === DEFAULT_REVIEWER) {
      problems.push(
        `${GATE_REVIEWER_REQUIRED}: ${what} from origin "${origin}" must name the ` +
          `human as "${prefix}<name>" (a person, not the default "${DEFAULT_REVIEWER}"); got reviewer: "${reviewer}"`,
      )
    }
  }

  return problems
}
