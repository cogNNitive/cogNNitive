import { Plugin } from '@opencode/plugin'
import { primaryCheckoutRules } from '../../../lib/primary-checkout-policy.mjs'

/**
 * Keeps a session out of the primary checkout.
 *
 * The primary is read-only and shared with every other session. Git hooks and the two dev
 * commands that rewrite the tree already refuse it, but a plain file edit by an agent had
 * no enforcement at all: OpenCode reads no PreToolUse hook config, and a permission rule in
 * `opencode.jsonc` cannot tell the primary from a worktree because `edit` resources are
 * location-relative.
 *
 * `ctx.location.project.canonical` is the discriminator, and it only exists at runtime, so
 * this is a plugin. The decision itself lives in `scripts/lib/primary-checkout-policy.mjs`
 * and is unit-tested; this file is the thin wiring.
 *
 * Session permissions are replaced on each admitted prompt, which keeps the rule in force
 * for sessions created before the plugin loaded and for any session re-entering the
 * primary. A session already in its own worktree gets an empty array and is left alone.
 *
 * It lives under `scripts/` rather than `.opencode/plugins/` because `.opencode/` is
 * gitignored here: the repo has no OpenCode config of its own, and a plugin nobody clones
 * protects nobody. `opencode.jsonc` loads it by path instead.
 */
export default Plugin.define({
  id: 'cognnitive.primary-readonly',
  async setup(ctx) {
    await ctx.session.hook('prompt', async (event) => {
      const rules = primaryCheckoutRules({
        directory: ctx.location.directory,
        canonical: ctx.location.project.canonical,
      })
      if (rules.length === 0) return

      await ctx.session.update({
        sessionID: event.sessionID,
        permissions: rules,
      })
    })
  },
})
