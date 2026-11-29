/**
 * scripts/lib/primary-checkout-policy.mjs
 *
 * The primary checkout is read-only: it is the integration and release point, and every
 * other session shares it. Three layers already refuse to write there —
 * `.githooks/pre-commit|pre-merge-commit|pre-rebase` for git operations, and
 * `scripts/verify.js` / `scripts/regen.js` for the two dev commands that rewrite the tree.
 *
 * None of them covers a plain file edit by an agent, and OpenCode reads no PreToolUse hook
 * config, so nothing stopped a session from writing into the shared tree while other
 * sessions were live in it. On 2026-11-29 three sessions were sitting in the primary.
 *
 * OpenCode evaluates permissions itself, so a plugin only supplies the rules. What
 * configuration cannot express is *which* checkout the session is in: an `edit` resource
 * is location-relative, so `scripts/verify.js` matches identically in the primary and in a
 * worktree. The canonical project directory is the discriminator, and it only exists at
 * runtime — which is why this is a plugin and not an `opencode.jsonc` rule.
 */
import { resolve } from 'node:path'

/**
 * True when two paths name the same checkout. OpenCode normalises backslashes to slashes
 * and matches case-insensitively on Windows, so this does the same; otherwise a rule built
 * from `D:\...` would never match a resource reported as `d:/...`.
 */
export function samePath(a, b) {
  if (!a || !b) return false
  const normalise = (p) => resolve(p).replace(/\\/g, '/').replace(/\/+$/, '')
  const left = normalise(a)
  const right = normalise(b)
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

/**
 * The permission rules a session needs so it cannot write into the primary checkout.
 *
 * A session whose directory is its own worktree gets nothing: a worktree exists to be
 * written, and it is the lane this repository prescribes. A session sitting in the
 * canonical checkout gets an `edit` deny, which moves the work into a worktree instead of
 * into the tree every other session shares. The shell denies are defence in depth for the
 * operations the git hooks already refuse — a session in the primary should not be running
 * them at all, and a client that bypasses a hook still meets the permission check.
 *
 * @param {{ directory?: string, canonical?: string }} [checkout]
 * @returns {Array<{ action: string, resource: string, effect: 'deny' }>}
 */
export function primaryCheckoutRules({ directory, canonical } = {}) {
  if (!samePath(directory, canonical)) return []
  return [
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'shell', resource: '*rm *', effect: 'deny' },
    { action: 'shell', resource: '*git checkout *', effect: 'deny' },
    { action: 'shell', resource: '*git reset *', effect: 'deny' },
  ]
}
