'use strict'

/**
 * scripts/lib/artifact-lanes.js
 *
 * Which lane owns a generated path, and who is forced to commit it.
 *
 * This module is DESCRIPTIVE. It answers "is this generator output classified?" and
 * nothing else. It deliberately does NOT grant write-back authority: `checkRegen`'s
 * `--tolerant` split keeps reading `sharedArtifactLabel` directly, so adding an entry
 * here can never make a path the lane may push. A must-commit path stays foreign to the
 * lane on purpose; letting the lane write it back is an open maintainer decision.
 *
 * Why the classification exists at all: `SHARED_ARTIFACTS` in
 * `scripts/lib/shared-artifacts.js` is a closed list of seven path shapes that nobody is
 * forced to extend. `iNNfo/packages/nn-core/src/schema/canonical-registry.ts` was the
 * output of `scripts/generate-canonical-registry.mjs` for months and matched none of
 * them, so it was neither lane-owned nor declared as something a PR must commit. On
 * 2026-11-29 that gap turned `main` red five times: the file embeds the text of every spec
 * body `scripts/generate-canonical-registry.mjs` maps, so a PR that moves any one of those
 * specs produces a registry the branch must carry, no PR did, and the merge composed the
 * drift.
 *
 * `scripts/check-artifact-exhaustiveness.mjs` walks every generator in the repository and
 * fails when a generator's output lands in neither category below. That guard is the
 * teeth: a new generator, or a new output added to an existing one, reddens the gate
 * until somebody classifies it here.
 *
 * Two categories, and they are not a ranking:
 *   - LANE_OWNED: every change to the path is a side effect of a source change
 *     elsewhere, so the `regen` lane rewrites it on `main` and a branch must not carry
 *     it (`regen.js --check --tolerant` accepts it). Membership is
 *     `shared-artifacts.js`; this module never redefines it.
 *   - MUST_COMMIT: a source file that happens to be generated. A branch MUST commit it,
 *     and the lane's write-back is not the answer (that is why `canonical-registry.ts`
 *     is here and not in `SHARED_ARTIFACTS`).
 *
 * A path may be both. The three test-gated artifacts are: the lane regenerates them on
 * `main`, and a PR that moves them must also commit them because a test — not the regen
 * gate — reads the committed bytes.
 */

const { sharedArtifactLabel, toPosix } = require('./shared-artifacts.js')

const LANE_OWNED = 'lane-owned'
const MUST_COMMIT = 'must-commit'

/**
 * Translates a narrow glob into a RegExp: `*` is one path segment, `**` is any number of
 * segments (including none). No braces, no character classes — the declarations below
 * need exactly these two.
 *
 * @param {string} glob
 * @returns {RegExp}
 */
function globToRegExp(glob) {
  let source = ''
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i]
    if (char === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          source += '(?:.*/)?'
          i += 2
        } else {
          source += '.*'
          i += 1
        }
      } else {
        source += '[^/]*'
      }
    } else if (char === '?') {
      source += '[^/]'
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return new RegExp(`^${source}$`)
}

/**
 * Paths a branch must commit. Every entry names the mechanism that forces it or the
 * decision it encodes, because an unexplained entry here is how the list rots.
 *
 * @type {Array<{ glob: string, reason: string }>}
 */
const MUST_COMMIT_ARTIFACTS = [
  {
    glob: 'iNNfo/packages/nn-core/src/schema/canonical-registry.ts',
    reason:
      'embeds the text of every spec body its generator maps, so any PR that edits a spec must commit the regenerated registry (scripts/generate-canonical-registry.mjs)',
  },
  {
    glob: 'skills/*/SKILL.md',
    reason:
      'hand-authored skill source: the frontmatter version (sync-versions), the Shared Rules region (build-skill-shared-rules) and the MCP tool region (generate-docs-facts) are rendered into it',
  },
  {
    glob: 'skills/nn-skills-lifecycle/scripts/skills-manager.js',
    reason: 'test-gated: scripts/build-skills-manager-bundle.test.mjs fails on a stale copy',
  },
  {
    glob: 'iNNfo/specs/bluepriNNts/console/nn-console.bundle.js',
    reason: 'test-gated: scripts/lib/console-bundle.test.js fails on a stale bundle',
  },
  {
    glob: 'iNNfo/specs/bluepriNNts/console/nn-icons.js',
    reason:
      'generated Lucide catalog (scripts/generate-nn-icons.mjs): the bundle, the console export and tests/schema/icons.test.ts read the committed bytes',
  },
  {
    glob: 'iNNfo/packages/nn-core/src/schema/icon-names.generated.ts',
    reason:
      'generated Lucide name list (scripts/generate-nn-icons.mjs): nn-core imports it, so a branch that moves the catalog must carry it',
  },
  {
    glob: 'test/fixtures/testlab/domaiNN_console.html',
    reason: 'test-gated: test/console-export.test.mjs fails on a stale fixture',
  },
  {
    glob: 'iNNfo/specs/bluepriNNts/*/samples/*_NN.md',
    reason:
      'sample models copied from test/_samples_nn by scripts/sync-samples.mjs; they ship with the blueprint, so a PR that moves the source must commit the copy',
  },
  {
    glob: 'docs/documentation/content/reference/mcp-tools.md',
    reason: 'published reference page with a generated MCP tool region (generate-docs-facts)',
  },
  {
    glob: 'docs/documentation/content/vocabulary.md',
    reason: 'rendered from iNNfo/specs/vocabulary.json (generate-vocabulary-doc)',
  },
  {
    glob: 'iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/references/parameters.md',
    reason: 'rendered from the coNNtent spec (generate-video-parameters-doc)',
  },
  {
    glob: 'docs/use/manifest-next.md',
    reason:
      'rendered skill manifest for the preview channel (scripts/manifest/generate-manifest.js)',
  },
  {
    glob: 'docs/llms.txt',
    reason: 'agent-facing docs index rendered from the docs models (generate-docsify-suite)',
  },
  {
    glob: 'docs/ai-index.yaml',
    reason: 'machine-readable docs index rendered from the docs models (generate-docsify-suite)',
  },
  {
    glob: 'docs/documentation/**/*.md',
    reason:
      'docs pages rendered by generate-docsify-suite; the source is the docs model, not the page',
  },
  {
    glob: 'iNNfo/specs/bluepriNNts/distribution/skills/nn-blueprint-package/scripts/build-package.cjs',
    reason:
      'package builder vendored into the embedded skill (build-package-primitives); the skill ships what it runs',
  },
]

/**
 * @type {Array<{ glob: string, reason: string, test: (posixPath: string) => boolean }>}
 */
const MUST_COMMIT_MATCHERS = MUST_COMMIT_ARTIFACTS.map((entry) => ({
  ...entry,
  test: globToRegExp(entry.glob).test.bind(globToRegExp(entry.glob)),
}))

/**
 * Every generator in the repository, with the committed paths it writes.
 *
 * This is the surface `check-artifact-exhaustiveness` walks. A script that only invokes
 * other declared generators is a `driver`, not a generator: it writes nothing of its own.
 *
 * @type {Array<{ id: string, script: string, outputs?: string[], driver?: boolean, note?: string }>}
 */
const GENERATORS = [
  {
    id: 'preflight-primitives',
    script: 'scripts/build-preflight-primitives.mjs',
    outputs: [
      'skills/nn-preflight/scripts/lib/version-status.generated.cjs',
      'skills/nn-preflight/scripts/lib/provenance-link.generated.cjs',
      'skills/nn-preflight/scripts/lib/provenance-link-repo.generated.cjs',
      'skills/nn-preflight/scripts/lib/blueprint-channels.generated.cjs',
      'skills/nn-preflight/scripts/lib/naming-contract.generated.cjs',
      'skills/nn-preflight/scripts/lib/fs-noise.generated.cjs',
      'skills/nn-update/scripts/lib/nn-core.generated.cjs',
    ],
  },
  {
    id: 'blueprint-package',
    script: 'scripts/build-blueprint-package.mjs',
    // The one committed artifact it produces is not written here: the archive is built in a temp
    // staging copy and packed to the out-dir argument, so nothing under the repository changes.
    // `driver: true` is the classification the guard asks for when a generator writes no
    // repository path: it is still walked, and it still has to stay classified.
    driver: true,
    note: 'writes one package archive to the out-dir argument; no committed path',
  },
  {
    id: 'skills-manager-bundle',
    script: 'scripts/build-skills-manager-bundle.mjs',
    outputs: ['skills/nn-skills-lifecycle/scripts/skills-manager.js'],
  },
  {
    id: 'skill-shared-rules',
    script: 'scripts/build-skill-shared-rules.mjs',
    outputs: ['skills/*/SKILL.md'],
  },
  {
    id: 'blueprint-catalog',
    script: 'scripts/blueprint-catalog.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/catalog.json', 'docs/innfo/blueprints/catalog.json'],
  },
  {
    id: 'blueprint-manifests',
    script: 'scripts/generate-blueprint-manifests.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/*/blueprint.json'],
  },
  {
    id: 'core-mirror',
    script: 'scripts/build-core-mirrors.mjs',
    outputs: [
      'skills/nn-sources/scripts/lib/nn-core.generated.cjs',
      'iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/nn-core.generated.cjs',
      'skills/nn-update/scripts/lib/nn-core.generated.cjs',
    ],
  },
  {
    id: 'field-registry',
    script: 'iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/build-field-registry.mjs',
    outputs: [
      'iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/field-registry.generated.json',
    ],
  },
  {
    id: 'canonical-registry',
    script: 'scripts/generate-canonical-registry.mjs',
    outputs: ['iNNfo/packages/nn-core/src/schema/canonical-registry.ts'],
  },
  {
    id: 'address-module',
    script: 'scripts/export-address-module.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/console/nn-address.generated.js'],
  },
  {
    id: 'procedure-fold-module',
    script: 'scripts/export-procedure-fold.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/console/nn-procedure-fold.generated.js'],
  },
  {
    id: 'console-payload',
    script: 'scripts/build-console-payload.mjs',
    outputs: [
      'iNNfo/specs/bluepriNNts/console/console-payload.generated.cjs',
      'iNNfo/specs/bluepriNNts/console/nn-slug.generated.js',
    ],
  },
  {
    id: 'console-bundle',
    script: 'scripts/build-console-bundle.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/console/nn-console.bundle.js'],
  },
  {
    id: 'nn-icons',
    script: 'scripts/generate-nn-icons.mjs',
    outputs: [
      'iNNfo/specs/bluepriNNts/console/nn-icons.js',
      'iNNfo/packages/nn-core/src/schema/icon-names.generated.ts',
    ],
  },
  {
    id: 'mcp-bundle',
    script: 'scripts/build-mcp-bundle.mjs',
    outputs: ['iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js'],
  },
  {
    id: 'samples-parity',
    script: 'scripts/sync-samples.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/*/samples/*_NN.md'],
  },
  {
    id: 'version-parity',
    script: 'scripts/sync-versions.mjs',
    outputs: [
      'package.json',
      'package-lock.json',
      'iNNfo/packages/*/package.json',
      'skills/*/SKILL.md',
    ],
  },
  {
    id: 'console-shells-fresh',
    script: 'scripts/build-console-shells.mjs',
    outputs: ['**/artifact_shell.html'],
  },
  {
    id: 'console-fixture',
    script: 'scripts/export-console.mjs',
    outputs: ['test/fixtures/testlab/domaiNN_console.html', '**/artifact_shell.html'],
  },
  {
    id: 'docs-facts',
    script: 'scripts/generate-docs-facts.mjs',
    outputs: ['skills/nn-innfo/SKILL.md', 'docs/documentation/content/reference/mcp-tools.md'],
  },
  {
    id: 'vocabulary-doc',
    script: 'scripts/generate-vocabulary-doc.mjs',
    outputs: ['docs/documentation/content/vocabulary.md'],
  },
  {
    id: 'video-parameters-doc',
    script: 'scripts/generate-video-parameters-doc.mjs',
    outputs: ['iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/references/parameters.md'],
  },
  {
    id: 'docs-master',
    script: 'scripts/generate-docs-master.mjs',
    outputs: ['docs/documentation/master.md'],
  },
  {
    id: 'docsify-suite',
    script: 'scripts/generate-docsify-suite.mjs',
    outputs: ['docs/llms.txt', 'docs/ai-index.yaml', 'docs/documentation/**/*.md'],
  },
  {
    id: 'manifest',
    script: 'scripts/manifest/generate-manifest.js',
    outputs: ['docs/use/manifest-next.md'],
  },
  {
    id: 'package-primitives',
    script: 'scripts/build-package-primitives.mjs',
    outputs: [
      'iNNfo/specs/bluepriNNts/distribution/skills/nn-blueprint-package/scripts/build-package.cjs',
    ],
  },
  {
    id: 'package-verifier-mirror',
    script: 'scripts/build-package-verifier-mirror.mjs',
    outputs: ['scripts/lib/package-verifier.generated.cjs'],
  },
  {
    id: 'docs-site',
    script: 'scripts/build-docs.mjs',
    driver: true,
    note: 'builds the packages and invokes blueprint-catalog, generate-docs-facts, generate-docsify-suite and generate-docs-master; it writes no artifact of its own',
  },
]

const COMPILED_OUTPUTS = GENERATORS.map((generator) => ({
  id: generator.id,
  script: generator.script,
  tests: (generator.outputs || []).map((glob) => ({ glob, test: globToRegExp(glob) })),
}))

/**
 * The lanes a path belongs to. Empty means unclassified — which is what
 * `check-artifact-exhaustiveness` exists to redden on.
 *
 * @param {string} path - repository-relative path, either separator style.
 * @returns {string[]} zero, one or two of LANE_OWNED / MUST_COMMIT.
 */
function artifactLanes(path) {
  const posix = toPosix(path)
  const lanes = []
  if (sharedArtifactLabel(posix) !== null) lanes.push(LANE_OWNED)
  if (MUST_COMMIT_MATCHERS.some((matcher) => matcher.test(posix))) lanes.push(MUST_COMMIT)
  return lanes
}

/**
 * Classifies a path and explains the verdict.
 *
 * @param {string} path
 * @returns {{ path: string, lanes: string[], laneLabel: string | null, mustCommitReason: string | null }}
 */
function describeLane(path) {
  const posix = toPosix(path)
  const matcher = MUST_COMMIT_MATCHERS.find((entry) => entry.test(posix))
  return {
    path: posix,
    lanes: artifactLanes(posix),
    laneLabel: sharedArtifactLabel(posix),
    mustCommitReason: matcher ? matcher.reason : null,
  }
}

/**
 * The declarations whose output globs match `path`.
 *
 * @param {string} path
 * @param {typeof COMPILED_OUTPUTS} [compiled]
 * @returns {Array<{ id: string, glob: string }>}
 */
function generatorsFor(path, compiled = COMPILED_OUTPUTS) {
  const posix = toPosix(path)
  const hits = []
  for (const generator of compiled) {
    for (const output of generator.tests) {
      if (output.test.test(posix)) hits.push({ id: generator.id, glob: output.glob })
    }
  }
  return hits
}

module.exports = {
  LANE_OWNED,
  MUST_COMMIT,
  MUST_COMMIT_ARTIFACTS,
  GENERATORS,
  globToRegExp,
  artifactLanes,
  describeLane,
  generatorsFor,
}
