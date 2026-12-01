'use strict'

/**
 * scripts/lib/release-state.js
 *
 * `release_tag` is release STATE, not catalog content.
 *
 * A blueprint's `release_tag` is derived from the newest `blueprints-v*` git tag whose
 * tree for that entry equals HEAD's, so it moves when a tag is cut and when a commit
 * lands, without any catalog content changing. Two guards compare a committed catalog
 * against a freshly rendered one, and both must ignore that field or they would make an
 * offline gate depend on the tag set — and force a session that changed one blueprint to
 * commit a restamp of every entry it never decided.
 *
 * The normalisation lives here, once, so the two guards cannot drift apart again:
 *   - `scripts/blueprint-catalog.mjs --check` (its own catalog);
 *   - `scripts/regen.js --check` (the `docs/innfo/blueprints/catalog.json` mirror).
 */

/**
 * The catalog text with every `release_tag` value replaced by a fixed placeholder.
 *
 * `release_tag` is release state — it is derived from the newest `blueprints-v*` git
 * tag — and `scripts/verify.js` promises a gate that is deterministic **without**
 * release tags ("Release state (pins, tags, the published manifest) is checked by the
 * release workflow, not here"). Comparing it here made the gate depend on the tag set:
 * cutting a `blueprints-v*` tag instantly reddened every branch until the committed pin
 * was regenerated. Both guards therefore compare catalog *content* only.
 *
 * @param {string} text
 * @returns {string}
 */
function withoutReleaseTag(text) {
  return text.replace(/("release_tag"\s*:\s*)(?:"(?:[^"\\]|\\.)*"|null)/g, '$1"<release-state>"')
}

module.exports = { withoutReleaseTag }
