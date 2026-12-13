/**
 * Git 2.43 lets `checkout -B` / `switch -C` take a branch that another worktree has
 * checked out; Git 2.44 refuses. Taking it advances that worktree's HEAD while its index
 * and tree stay behind (the 2026-12-13 phantom-stage incident).
 */

/**
 * Parses the output of `git --version` (for example `git version 2.43.0.windows.1`).
 * @param {string} text
 * @returns {{ major: number, minor: number } | null}
 */
export function parseGitVersion(text) {
  const match = /git version (\d+)\.(\d+)/.exec(String(text ?? ''))
  return match ? { major: Number(match[1]), minor: Number(match[2]) } : null
}

/**
 * The warning line `nn-session status` prints for a Git that predates the 2.44 refusal,
 * or `null` when the version is new enough or cannot be read.
 * @param {string} text output of `git --version`
 * @returns {string | null}
 */
export function oldGitWarning(text) {
  const v = parseGitVersion(text)
  if (!v || v.major > 2 || (v.major === 2 && v.minor >= 44)) return null
  return (
    `⚠️ Git ${v.major}.${v.minor} lets \`checkout -B\`/\`switch -C\` take a branch another ` +
    'worktree has checked out (the phantom-stage incident); upgrade Git to 2.44 or newer.'
  )
}
