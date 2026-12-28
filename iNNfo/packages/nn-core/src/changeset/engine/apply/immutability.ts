/** Proposal immutability (D1): apply may rewrite only annotation lines. */
import { EXECUTION_FACT_KEYS } from '../../../index.js'

/**
 * Execution annotation keys: the only per-change lines apply may rewrite. The
 * execution-fact list comes from the changeset core module, so a new fact key
 * (such as `extracted_slugs`) is an annotation everywhere at once.
 */
const ANNOTATION_LINE_RE = new RegExp(
  `^(${['status', 'resolution', 'applied_at', 'batch', ...EXECUTION_FACT_KEYS].join('|')})::`,
)

/**
 * The normative lines of every `## NN Change` block: the heading and every non-blank,
 * non-annotation line, in document order. Used to assert proposal immutability on apply.
 */
function normativeChangeLines(text: string): string[] {
  const out: string[] = []
  let inBlock = false
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '')
    if (/^##\s+NN\s+Change:/.test(line.trim())) {
      inBlock = true
      out.push(line.trim())
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      inBlock = false
      continue
    }
    if (!inBlock) continue
    if (line.trim() === '') continue
    if (ANNOTATION_LINE_RE.test(line.trim())) continue
    out.push(line)
  }
  return out
}

/** True when `writeBack` alters a normative line of any change block relative to `input`. */
export function altersNormativeLines(input: string, writeBack: string): boolean {
  const before = normativeChangeLines(input)
  const after = normativeChangeLines(writeBack)
  if (before.length !== after.length) return true
  return before.some((line, i) => line !== after[i])
}
