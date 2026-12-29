#!/usr/bin/env node

/**
 * scripts/build/build-preflight-primitives.mjs
 *
 * Bundles the platform-neutral primitives from `@cognnitive/nn-core` into
 * committed, zero-dependency CommonJS artifacts that distributed skills can `require()`.
 *
 * Targets (kept in step with BUNDLE_TARGETS below, and with the `outputs` this generator
 * declares in scripts/lib/artifact-lanes.js; a path missing from either list is a path no
 * gate classifies):
 *   1. skills/nn-preflight/scripts/lib/version-status.generated.cjs (versionStatus.ts)
 *   2. skills/nn-preflight/scripts/lib/naming-contract.generated.cjs (naming/index.ts)
 *   3. skills/nn-update/scripts/lib/nn-core.generated.cjs (parser, scaffold, freeze_slugs)
 *   4. skills/nn-preflight/scripts/lib/provenance-link.generated.cjs (provenanceLink.ts)
 *   5. skills/nn-preflight/scripts/lib/provenance-link-repo.generated.cjs (provenance-link.js)
 *   6. skills/nn-preflight/scripts/lib/blueprint-channels.generated.cjs (blueprint-channels.js)
 *   7. skills/nn-preflight/scripts/lib/fs-noise.generated.cjs (fs-noise.ts)
 *   8. skills/nn-preflight/scripts/lib/legacy-layout.generated.cjs (legacy/)
 *   9. skills/nn-preflight/scripts/lib/frontmatter.generated.cjs (frontmatter.js)
 *
 * Usage:
 *   node scripts/build/build-preflight-primitives.mjs [--check]
 *
 *   --check   render all bundles and compare to committed files; exit 1 on drift.
 */

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { artifactStaleLine } from '../lib/artifact-staleness.js'
import { normaliseBundlePaths } from '../lib/bundle-path-normaliser.js'

const require = createRequire(import.meta.url)

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')

const BUNDLE_TARGETS = [
  {
    name: 'version-status',
    entry: path.join(
      REPO_ROOT,
      'iNNfo',
      'packages',
      'nn-core',
      'src',
      'workspace',
      'integrity',
      'versionStatus.ts',
    ),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'version-status.generated.cjs',
    ),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core/src/workspace/integrity/versionStatus.ts\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // The provenance LINKING rule (origin → the one record that describes it). The lock
    // itself is read by `scripts/lib/provenance-link.js`, so both the CLI and the skills
    // bundle share one reading path and one linking rule.
    name: 'provenance-link',
    entry: path.join(
      REPO_ROOT,
      'iNNfo',
      'packages',
      'nn-core',
      'src',
      'workspace',
      'integrity',
      'provenanceLink.ts',
    ),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'provenance-link.generated.cjs',
    ),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core/src/workspace/integrity/provenanceLink.ts\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // The provider that reads the provenance lock. It is bundled from the repository
    // source so the distributed skills run the SAME reader as the preflight CLI and the
    // depth-0 reader (`node_modules` never ships inside a skill).
    name: 'provenance-link-repo',
    entry: path.join(REPO_ROOT, 'scripts', 'lib', 'provenance-link.js'),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'provenance-link-repo.generated.cjs',
    ),
    platform: 'node',
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: scripts/lib/provenance-link.js (which uses the bundled provenanceLink.ts rule)\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // The channel list, same reason: `install` and `check` must resolve a name through one
    // implementation, including the third-party consent rule.
    name: 'blueprint-channels',
    entry: path.join(REPO_ROOT, 'scripts', 'lib', 'blueprint-channels.js'),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'blueprint-channels.generated.cjs',
    ),
    platform: 'node',
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: scripts/lib/blueprint-channels.js\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // The tooling frontmatter reader: scripts require the source, skills this bundle.
    name: 'frontmatter',
    entry: path.join(REPO_ROOT, 'scripts', 'lib', 'frontmatter.js'),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'frontmatter.generated.cjs',
    ),
    platform: 'node',
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: scripts/lib/frontmatter.js\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    name: 'naming-contract',
    entry: path.join(REPO_ROOT, 'iNNfo', 'packages', 'nn-core', 'src', 'naming', 'index.ts'),
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'naming-contract.generated.cjs',
    ),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core/src/naming/index.ts\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // OS shell files and backup folders. `nn-mcp` (init_domain) and both skills read
    // this one list, so a name added here reaches every discovery path at once.
    name: 'fs-noise',
    entry: path.join(REPO_ROOT, 'iNNfo', 'packages', 'nn-core', 'src', 'fs-noise.ts'),
    out: path.join(REPO_ROOT, 'skills', 'nn-preflight', 'scripts', 'lib', 'fs-noise.generated.cjs'),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core/src/fs-noise.ts\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    // The retired-layout detector and the repair command: preflight and nn-mcp must
    // answer the same domaiNN with the same text.
    name: 'legacy-layout',
    contents: [
      "export { hasLegacyExecutionsDomain, legacyExecutionsDetail } from './src/legacy/executions-layout.ts'",
      "export { migrateDomainCommand } from './src/legacy/migrate-command.ts'",
    ].join('\n'),
    resolveDir: path.join(REPO_ROOT, 'iNNfo', 'packages', 'nn-core'),
    platform: 'node',
    out: path.join(
      REPO_ROOT,
      'skills',
      'nn-preflight',
      'scripts',
      'lib',
      'legacy-layout.generated.cjs',
    ),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core/src/legacy\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' */\n// @ts-nocheck',
  },
  {
    name: 'nn-update-core',
    // Several core modules behind one synthetic entry (the barrel would pull the whole package).
    contents: [
      "export { planDomainScaffold } from './src/scaffold/domain.ts'",
      "export { parseKnowledge, serializeKnowledge } from './src/parser/index.ts'",
      "export { applyMutation, freeze_slugs } from './src/mutate.ts'",
      "export { buildLineageChangeset } from './src/changeset/lineage/builder.ts'",
      "export { resolveBlueprintSchema } from './src/schema/compose.ts'",
    ].join('\n'),
    resolveDir: path.join(REPO_ROOT, 'iNNfo', 'packages', 'nn-core'),
    platform: 'node',
    out: path.join(REPO_ROOT, 'skills', 'nn-update', 'scripts', 'lib', 'nn-core.generated.cjs'),
    banner:
      '/**\n' +
      ' * GENERATED FILE — DO NOT EDIT.\n' +
      ' * Source: iNNfo/packages/nn-core (planDomainScaffold, parseKnowledge, serializeKnowledge, freeze_slugs)\n' +
      ' * Regenerate: node scripts/build/build-preflight-primitives.mjs\n' +
      ' * Drift-guarded by scripts/verify.js (build-preflight-primitives --check).\n' +
      ' *\n' +
      ' * Includes third-party code:\n' +
      ' *   - yaml (ISC - Copyright (c) Eemeli Aro <eemeli@gmail.com>)\n' +
      ' */\n// @ts-nocheck',
  },
]

/** Resolve esbuild from the hoisted iNNfo workspace (root has no node_modules). */
function loadEsbuild() {
  for (const base of [
    path.join(REPO_ROOT, 'iNNfo'),
    REPO_ROOT,
    path.join(process.cwd(), 'iNNfo'),
    process.cwd(),
  ]) {
    try {
      return require(require.resolve('esbuild', { paths: [base] }))
    } catch {
      // try the next base
    }
  }
  throw new Error(
    'esbuild not found. Run `npm ci` in iNNfo/ so the hoisted esbuild/tsup dependency is available.',
  )
}

async function renderTarget(target) {
  const esbuild = loadEsbuild()
  const result = await esbuild.build({
    ...(target.contents
      ? { stdin: { contents: target.contents, resolveDir: target.resolveDir, loader: 'ts' } }
      : { entryPoints: [target.entry] }),
    bundle: true,
    format: 'cjs',
    platform: target.platform ?? 'neutral',
    target: 'node20',
    write: false,
    legalComments: 'none',
    absWorkingDir: REPO_ROOT,
    nodePaths: [
      path.join(REPO_ROOT, 'iNNfo', 'node_modules'),
      path.join(process.cwd(), 'iNNfo', 'node_modules'),
      path.join(REPO_ROOT, 'node_modules'),
      path.join(process.cwd(), 'node_modules'),
    ],
    banner: { js: target.banner },
  })
  // Rewrite esbuild's module comments to be checkout-independent. esbuild prints each
  // module's location relative to the checkout, so a junctioned node_modules or a different
  // checkout path renders different bytes for identical source (issue #1455).
  return normaliseBundlePaths(result.outputFiles[0].text.replace(/\r\n/g, '\n'))
}

async function main() {
  const check = process.argv.includes('--check')
  const outIdx = process.argv.indexOf('--out')
  const outDir =
    outIdx !== -1 && process.argv[outIdx + 1] ? path.resolve(process.argv[outIdx + 1]) : null
  let driftCount = 0

  for (const target of BUNDLE_TARGETS) {
    const targetOut = outDir ? path.join(outDir, path.basename(target.out)) : target.out
    const rel = path.relative(REPO_ROOT, targetOut) || targetOut
    const rendered = await renderTarget(target)

    if (check) {
      const committed = fs.existsSync(targetOut)
        ? fs.readFileSync(targetOut, 'utf-8').replace(/\r\n/g, '\n')
        : null
      if (rendered !== committed) {
        console.error(
          `build-preflight-primitives: DRIFT — ${rel} is stale. Re-run without --check.`,
        )
        console.error(artifactStaleLine(rel))
        driftCount++
      } else {
        console.log(`build-preflight-primitives: OK — ${rel} is up to date.`)
      }
    } else {
      fs.mkdirSync(path.dirname(targetOut), { recursive: true })
      fs.writeFileSync(targetOut, rendered, 'utf-8')
      console.log(`build-preflight-primitives: wrote ${rel}.`)
    }
  }

  if (check && driftCount > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err && err.message ? err.message : err)
  process.exit(2)
})
