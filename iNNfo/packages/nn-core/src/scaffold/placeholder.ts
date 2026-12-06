/**
 * The prose a scaffolded model carries in a text concept nobody has written yet.
 *
 * The scaffold writes it and drift reads it as "no text": one function for both, so the two
 * can never disagree about what an untouched text concept looks like.
 */
export function conceptTextPlaceholder(conceptName: string): string {
  return `_Describe ${conceptName} here._`
}
