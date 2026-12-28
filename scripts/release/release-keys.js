/**
 * scripts/release/release-keys.js
 *
 * Authoritative table of allowed release keys, copied repository paths,
 * site additions, and release-owned paths in cogNNitive-web.
 */

const RELEASE_KEYS = Object.freeze(['skills', 'blueprints', 'nn-mcp', 'nn-console'])

/** The modules `scripts/export-console.mjs` imports; they ship flat beside it. */
const CONSOLE_EXPORT_MODULES = Object.freeze([
  'scripts/console-export-assets.mjs',
  'scripts/console-export-embeds.mjs',
  'scripts/console-export-files.mjs',
  'scripts/console-export-open.mjs',
  'scripts/console-export-output.mjs',
  'scripts/console-export-page.mjs',
  'scripts/console-export-rebase.mjs',
  'scripts/console-export-runs.mjs',
  'scripts/console-export-scaffold.mjs',
  'scripts/console-export-scan.mjs',
  'scripts/console-export-status.mjs',
  'scripts/console-export-versions.mjs',
  'scripts/console-export-write.mjs',
])

/**
 * Files whose bytes the release owns after it publishes: `stampCatalog` writes the tag being
 * released into them, so the copy committed in the monorepo is cosmetic and always one tag
 * behind. Two readers share this one list.
 *
 * `blueprints` excludes them from its change set — a commit that only restamps them is
 * bookkeeping, and would cut the release that restamps them again. `publish-web` carries the
 * target's copy across instead of overwriting it with the monorepo's, the same rule
 * `RELEASE_OWNED_GLOBS` already applies to the docs site. A publish runs after the release
 * legs in the same push, so copying the cosmetic copy over the stamped one made every release
 * advertise the previous tag (#1233). Carrying the target's copy froze whatever stamp was
 * already wrong, and a published tag can never repair itself (`release.yml` runs the code of
 * the tag it checks out), so the publish also restamps an entry older than the newest
 * `blueprints-v*` tag in the checkout, from the tag list and never from the monorepo copy.
 */
const RELEASE_STAMPED_PATHS = Object.freeze(['iNNfo/specs/bluepriNNts/catalog.json'])

const RELEASE_TABLE = Object.freeze({
  skills: Object.freeze({
    repoPaths: Object.freeze(['skills']),
    changePaths: Object.freeze(['skills']),
    /**
     * The built skill artifacts (`skills-manager.js`, the `*.generated.cjs` modules) ship code
     * whose sources live in `scripts/lib/` and `nn-core`, which belong to no key. When a commit
     * carries one of them, that rebuild is the only trace the change leaves under `skills/`, so
     * it counts (#1222: skills-v5.4.4 kept the old engine). Version mirrors still never count,
     * and neither does the regen write-back commit, whatever it rewrites (plan-auto-tags.js).
     */
    countsBuiltArtifacts: true,
    sitePaths: Object.freeze([]),
  }),
  blueprints: Object.freeze({
    repoPaths: Object.freeze(['iNNfo/specs']),
    /**
     * `manifest/source.yaml` is the blueprint inventory. Declaring a blueprint there is a
     * distribution change even when no spec file moved: until a blueprints release pins it,
     * the manifest cannot be assembled for any other key (a new blueprint has no pin to
     * retain). Counting the inventory here is what makes that release happen first.
     */
    changePaths: Object.freeze(['iNNfo/specs', 'manifest/source.yaml']),
    /**
     * `catalog.json` is generated *from the release tags*: a commit that only restamps it
     * is bookkeeping, not a blueprint change. Counting it as one closes a loop —
     * restamp, tag, and the new tag makes the next restamp different, so it tags again.
     * `run-release.js` stamps that file at publish time anyway, so nothing is lost.
     */
    ignoredRepoPaths: RELEASE_STAMPED_PATHS,
    sitePaths: Object.freeze([]),
  }),
  'nn-mcp': Object.freeze({
    repoPaths: Object.freeze([
      'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js',
      // The nn-core public API (#1255) ships beside the MCP bundle under this same key: no new
      // key, no credential. Its CDN names come from `nn-core-api-cdn.js`.
      'iNNfo/packages/nn-core/bin/nn-core-api.cjs',
      'iNNfo/packages/nn-core/bin/nn-core-api.d.ts',
      'iNNfo/packages/nn-core/bin/nn-core-api.cjs.sha256',
    ]),
    /**
     * The repo paths are generated artifacts, which are never a trigger, so the source has
     * to be listed here: without it the key would only ship when somebody edited a version by
     * hand, which is the lane this file feeds. `nn-core` belongs on the list because the bundle
     * embeds it: a core change that never released nn-mcp would leave consumers on the old code.
     */
    changePaths: Object.freeze([
      'iNNfo/packages/nn-mcp/src',
      'iNNfo/packages/nn-mcp/test',
      'iNNfo/packages/nn-core/src',
    ]),
    sitePaths: Object.freeze(['docs/innfo/cdn/manifest.json']),
  }),
  'nn-console': Object.freeze({
    repoPaths: Object.freeze([
      'iNNfo/specs/bluepriNNts/console',
      'scripts/export-console.mjs',
      'scripts/console-views.mjs',
      ...CONSOLE_EXPORT_MODULES,
    ]),
    changePaths: Object.freeze([
      'iNNfo/specs/bluepriNNts/console',
      'scripts/export-console.mjs',
      'scripts/console-views.mjs',
      ...CONSOLE_EXPORT_MODULES,
    ]),
    sitePaths: Object.freeze([]),
  }),
})

/**
 * Unique list of distribution paths in the monorepo copied to cogNNitive-web.
 * Note: 'iNNfo/specs/bluepriNNts/console' is a subset of 'iNNfo/specs',
 * so the root distribution surface copies 'iNNfo/specs'.
 */
const DISTRIBUTION_PATHS = Object.freeze([
  'skills',
  'iNNfo/specs',
  'iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js',
  'iNNfo/packages/nn-core/bin/nn-core-api.cjs',
  'iNNfo/packages/nn-core/bin/nn-core-api.d.ts',
  'iNNfo/packages/nn-core/bin/nn-core-api.cjs.sha256',
  'scripts/export-console.mjs',
  'scripts/console-views.mjs',
  ...CONSOLE_EXPORT_MODULES,
  'THIRD_PARTY.md',
  'LICENSE',
  'third-party/licenses',
])

/**
 * Globs and paths in cogNNitive-web docs/ owned strictly by the release workflow.
 * Push-to-main publishing MUST preserve these and MUST NOT overwrite or delete them.
 *
 * `innfo/cdn/innfo-mcp-v*.bundle.js` is retained on purpose: the cutover retires the
 * name but the already-published CDN files stay immutable and must survive a Pages
 * push (design D5). Nothing emits it any more.
 */
const RELEASE_OWNED_GLOBS = Object.freeze([
  'innfo/cdn/nn-mcp-v*.bundle.js',
  'innfo/cdn/innfo-mcp-v*.bundle.js',
  'innfo/cdn/nn-core-api-v*',
  'innfo/cdn/manifest.json',
  'use/manifest.md',
  'update/manifest.md',
  'use/manifests/*.md',
])

const RELEASE_OWNED_SITE_PATHS = RELEASE_OWNED_GLOBS

module.exports = {
  CONSOLE_EXPORT_MODULES,
  RELEASE_KEYS,
  RELEASE_TABLE,
  DISTRIBUTION_PATHS,
  RELEASE_OWNED_GLOBS,
  RELEASE_OWNED_SITE_PATHS,
  RELEASE_STAMPED_PATHS,
}
