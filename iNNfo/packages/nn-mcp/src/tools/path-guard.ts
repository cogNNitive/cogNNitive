/**
 * Workspace containment guards.
 *
 * Re-exports canonical implementations from @cognnitive/nn-core, plus the single-segment
 * name guard for names that come from tool arguments or document frontmatter.
 */

export {
  isInsideRoot,
  isSafeRelativeId,
  isDriveQualified,
  isDriveContained,
} from '@cognnitive/nn-core'

/** A single file or directory name: no separator, no drive, never `.` or `..`. */
const SAFE_NAME = /^[A-Za-z0-9._-]+$/

/** A name that would leave the directory it is joined to; `code` is the tool error code. */
export class UnsafePathError extends Error {
  readonly code = 'UNSAFE_PATH'
  constructor(
    readonly what: string,
    readonly value: string,
  ) {
    super(`Refusing ${what} "${value}": it must stay inside its directory.`)
    this.name = 'UnsafePathError'
  }
}

/** Throws {@link UnsafePathError} unless `name` is one plain path segment. */
export function assertSafeName(name: string, what: string): string {
  if (!SAFE_NAME.test(name) || name === '.' || name === '..') throw new UnsafePathError(what, name)
  return name
}
