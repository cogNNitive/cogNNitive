# Delta for nn-core-public-api

A bluepriNNt that vendors engine logic used to download the engine's source tarball, extract `nn-core/src` and `nn-mcp/src`, and compile the internal files `scope/index.js`, `parser/yaml.js`, `apply-change.js` and `propose-changeset.js` itself (#1255). Maintainer decision, 2026-12-05: option B, a public-API bundle inside the release. No npm package and no `NPM_TOKEN`.

## ADDED Requirements

### Requirement: nn-core declares one public entry
`iNNfo/packages/nn-core/src/public.ts` MUST be the single entry that names what bluepriNNts may use from nn-core, and it MUST list every exported name explicitly, never with `export *`.

#### Scenario: A public name is listed
- GIVEN a function a bluepriNNt needs, such as `parseChangeset`
- WHEN `public.ts` is read
- THEN the function appears by name in an `export { ... }` list

#### Scenario: A wildcard export is refused
- GIVEN a `public.ts` that contains `export * from './x.js'`
- WHEN `scripts/check-nn-core-public-api.mjs` runs
- THEN it exits 1 and says the entry must list every public name

### Requirement: The public entry covers the parser, the scope fold, changesets and the write path
The public entry MUST export `parseYaml`, `parseKnowledge`, `serializeKnowledge`, `slugify`, the scope fold (`findScopeChain`, `loadChain`, `resolve` and their companions), `parseChangeset`, `serializeChangeset`, `computeProposalSha`, `executeChangesetApply` and `writeProposedChangeset`.

#### Scenario: The write path is reachable without nn-mcp
- GIVEN the built `nn-core-api.cjs` in an empty directory
- WHEN a script requires it and reads `executeChangesetApply` and `writeProposedChangeset`
- THEN both are functions and nothing from `nn-mcp` was loaded

### Requirement: nn-core does not depend on nn-mcp
`@cognnitive/nn-core` MUST NOT import from `@cognnitive/nn-mcp`, and the changeset apply and propose engine, with every module it needs, MUST live in `iNNfo/packages/nn-core/src/changeset/engine/`.

#### Scenario: nn-mcp keeps its tools
- GIVEN the `nn-mcp` modules `apply-change`, `propose-changeset`, `spec` and `validate`
- WHEN a tool or a test imports them from `nn-mcp/src/tools/`
- THEN each module re-exports the nn-core implementation and every existing `nn-mcp` suite passes unchanged

### Requirement: The release ships the public API as one bundle
The `nn-mcp` release key MUST publish `nn-core-api-v<version>.cjs`, `nn-core-api-v<version>.d.ts` and `nn-core-api-v<version>.cjs.sha256` to `innfo/cdn/` beside `nn-mcp-v<version>.bundle.js`, and the release MUST NOT add a release key, an npm package or a credential.

#### Scenario: The digest verifies the downloaded pair
- GIVEN the three files of a release downloaded into one directory
- WHEN `sha256sum -c nn-core-api-v<version>.cjs.sha256` runs
- THEN it reports the bundle as OK

#### Scenario: A mismatching digest is never published
- GIVEN a committed digest that does not match the committed bundle
- WHEN the release leg stages the CDN files
- THEN it fails and writes nothing to `innfo/cdn/`

### Requirement: The bundle is a dependency-free, reproducible artifact
`iNNfo/packages/nn-core/bin/nn-core-api.cjs` MUST be one CommonJS file that requires nothing but Node built-ins, built from the tracked `nn-core` sources, and `node scripts/build-nn-core-api.mjs --check` MUST fail when the committed bytes differ from a fresh build.

#### Scenario: Two builds produce the same bytes
- GIVEN the same source tree
- WHEN the bundle is built twice
- THEN `nn-core-api.cjs`, `nn-core-api.d.ts` and `nn-core-api.cjs.sha256` are byte-identical

#### Scenario: A stale bundle is caught
- GIVEN a committed `nn-core-api.cjs` that no longer matches `public.ts`
- WHEN `--check` runs
- THEN it exits 1 and names the file that drifted

### Requirement: The bundle files are lane-owned derived artifacts
The three bundle files MUST be classified as lane-owned in the artifact lanes, rebuilt on `main` by the regen lane, and never committed by a feature branch.

#### Scenario: A feature branch does not carry the bundle
- GIVEN a pull request that changes `public.ts`
- WHEN `regen.js --check --tolerant` runs
- THEN the rebuilt bundle files are accepted as lane-owned drift

### Requirement: The public export surface is pinned by a committed snapshot
`iNNfo/packages/nn-core/public-api.json` MUST list the exact value and type names `public.ts` exports, and `scripts/check-nn-core-public-api.mjs` MUST fail, naming the difference, when an export is added or removed without updating it.

#### Scenario: An added export fails the gate
- GIVEN `public.ts` gains `export function brandNew(): void {}` and the snapshot is unchanged
- WHEN the gate runs
- THEN it exits 1 and the message names `brandNew` and `--update`

#### Scenario: A removed export fails the gate
- GIVEN `public.ts` drops `export { delta } from './c.js'` and the snapshot is unchanged
- WHEN the gate runs
- THEN it exits 1 and the message says `delta` was removed

#### Scenario: An intended change updates the snapshot
- GIVEN an intended change to the public surface
- WHEN `node scripts/check-nn-core-public-api.mjs --update` runs and the snapshot is committed
- THEN the next run exits 0
