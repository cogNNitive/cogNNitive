# blueprint-package

Objective: let a domaiNN owner turn their domain into an independent, self-contained bluepriNNt package (`.zip`), publishable later by any means, installable without Git, and updatable by core.
Branch: `session/blueprint-package`. Delivery: one PR per task; lane **heavy** (new public blueprint, package manifest schema, install path).
Test runner: `node --test <file>` for `scripts/` and `skills/`; `npx vitest run <file>` inside `iNNfo/packages/nn-core` and `nn-mcp`; `npm run verify:fast` before push.

## Specs

S1 — The feature has two independent stages. **Generate** produces a portable package and completes offline, with no network call and no publish decision. **Publish** is a separate, optional step owned by the author (e-mail, own site, GitHub Pages, paywall).
  - Acceptance: generating a package on a machine with networking disabled produces the same bytes as with it enabled.

S2 — The artifact is a plain `.zip` named `<name>_V_<x-y-z>.zip` whose root is the package tree: `spec_NN.md`, `blueprint.json`, `procedures/`, `samples/`, `skills/`, `README.md`. No custom extension, no git repository inside, no versioned subdirectory.
  - Acceptance: `unzip` of a released package reproduces a directory that resolves as a blueprint package; the archive contains no `.git` and no absolute paths.

S3 — There is exactly one manifest: `blueprint.json`, extended with `license`, `author`, `public`, `origin` and `contents[]` (path + sha256). The in-package `README.md` and the published landing page are both rendered from it. No second manifest file exists.
  - Acceptance: re-rendering from an unmodified manifest reproduces the committed `README.md` byte for byte, and a `--check` mode fails when it does not.

S4 — A procedure owns the steps and a single deterministic script does the packaging (assemble the tree, hash every file, render the README, write the zip). The procedure asks, confirms and gates; it never describes byte-level work as the guarantee.
  - Acceptance: the procedure document contains no hashing, archiving or rendering instruction that the script does not perform.

S5 — Structure comes from deterministic consolidation: the model's `parent_spec` chain, the domain's local `specs/*_spec_NN.md` specializations, and the fields the models actually use. No inference from element values.
  - Acceptance: two runs over the same domain produce identical structure; a concept declared differently by two specializations is reported as a conflict and refuses to consolidate automatically.

S6 — Public narrative comes from an interview whose drafts are derived from the domain (procedures, artifacts, applied changes, concepts). Every public section is author-confirmed; nothing is published unconfirmed.
  - Acceptance: a package whose `public` block was never confirmed cannot be built.

S7 — Samples are rebuilt with the real shape of two or three domain elements, with every value discarded and re-filled from the theme the author chooses. Coverage is engine-enforced for what the engine knows: one element per concept and every declared `select` option. Conditional fields are not an engine concept (`validation.conditional_fields` is a package-local convention), so they are exercised only when the package declares them, read from that declaration and never assumed.
  - Acceptance: a sample set that misses one concept or one declared `select` option fails the build; a package that declares `validation.conditional_fields` fails when one of them is not exercised, and one that declares none is not failed for a rule it never opted into.

S8 — `origin` (domain, blueprint_version, domain_commit, extracted_at) lives in the manifest and is never rendered publicly. `--strip-origin` removes it for hand-off; a test asserts no `origin.*` value appears in any public render.
  - Acceptance: with a populated `origin`, neither the README nor the landing output contains any of its values; removing the block changes nothing else in the renders.

S9 — Distribution has three levels: a library registry in core, a per-library catalog JSON, and the package. Third-party libraries are flagged (`third-party: true`) and never presented as vetted; core guarantees nothing about their content.
  - Acceptance: adding a third-party library requires explicit consent and its entries are labelled as unvetted in every listing.

S10 — Updates stay in core. The publisher writes `versions.json` beside the package; each blueprint declares the engine it needs and the format it is written against; `check_domain` reports the real state of a known library's blueprint and never falls back to `unlisted`.
  - Acceptance: an installed blueprint from a registered library reports `up to date`, `outdated` or `newer than published`; `unlisted` appears only for a blueprint absent from every registered library.

S11 — Precondition to S4: `procedure_start` must resolve a procedure shipped inside a blueprint when called from the domain root. Today it resolves against the server root (Engram `#3674`, defect 9), so a blueprint-shipped procedure is not resolvable by id and a probe wrote a stray run into the wrong domain.
  - Acceptance: a procedure shipped in an installed blueprint starts by id from a domain that only carries that blueprint, and writes its run under that domain.

S12 — Installation goes through core: `install --blueprint-file <zip>`. Every sha256 in `contents[]` is verified before any write; a mismatch aborts the whole install with no partial write. Provenance records `source: "file"`, and `status` labels the package `installed from file, no update source`.
  - Acceptance: a zip with one corrupted file installs nothing and reports which file failed; a clean zip installs and `status` shows the file-source label rather than `outdated` or `unlisted`.

S13 — The machine contract for an agent is the manifest served beside the landing page; the human page is its render. `llms.txt` may exist only if generated from the manifest.
  - Acceptance: an agent given only the landing URL can locate and read the manifest without parsing prose, and the manifest it reads is byte-identical to the one inside the zip.

## Tasks

| ID | Specs | Route | Status | Commit |
| --- | --- | --- | --- | --- |
| T0 | S11 | inline (engine fix + test) | done — no code change needed; behaviour already present, pinned by `nn-mcp/src/tools/procedure-floor.spec.ts` (4/4 green first run, no RED observed) | pending commit |
| T1 | S2 S3 S4 S5 S6 S7 S8 | delegated, split per unit (script, procedure, renderer, guards) | in progress — U1, U2, U2b, U3, U4b done; U4 pending | `d052ca83d`, `1a5bb8862`, `f0eb1bca1`, this PR |
| T2 | S12 | inline (installer path + tests) | merged in #1066 (`de0efa432`); S12 status label landed in #1068 (`bc5125ce`) | — |
| T3 | S9 S10 | delegated (registry, catalog, `check_domain`) | pending | — |
| T4 | S1 S13 | delegated (landing render + served manifest) | pending | — |
| T5 | S1 | coNNtent applies T1–T4, publishes to its own library, leaves the shared tag | pending | — |

T0 must land before T1's procedure is usable.

T1 units:
- **U1 — manifest contract** (done, `d052ca83d`): `nn-core/src/validator/packageManifest.ts` validates name/version/format_version, `contents[]` paths and digests, and keeps the legacy four-field manifest valid; `toPublicManifest` is the only projection a renderer may receive; `verifyPackageContents` fails on missing, mismatched and unlisted files and writes nothing. 10 tests in `packageManifest.spec.ts`; the whole validator folder stays green (46 tests).
- **U2 — deterministic packager** (done, `1a5bb8862`): `scripts/lib/blueprint-package.js` hashes the tree, renders the README from the public projection (throwing on a manifest that still carries `origin`), and writes a store-only ZIP with a fixed DOS timestamp so two runs are byte-identical. 10 tests; interoperability verified by extracting a produced archive with PowerShell `Expand-Archive`.
- **U2b — vendor the packager into the blueprint** (done, `f0eb1bca1`): `scripts/build-package-primitives.mjs` emits `build-package.cjs` (library + CLI in one CommonJS file) into a skill's `scripts/`, with `--dest` and a `--check` mode modelled on `build-core-mirrors.mjs`. The generated CLI builds a package, projects `origin` away from the README, keeps it in the manifest, and reports staleness. 2 end-to-end tests spawn the generated binary.
- **U3 — the `distribution` bluepriNNt** (done, this PR): `spec_NN.md` modelled on `blank` with one `Package` concept and the package contract in prose, `blueprint.json`, the `package-a-domain-as-an-independent-blueprint` procedure (eight steps, `check-procedures-runnable` green), its `usage_procedures_NN.md`, and the embedded `nn-blueprint-package` skill with the vendored `build-package.cjs`.
- **U4 — samples with enforced coverage** (pending): one element per concept, every conditional field, every `select` option, built from real shape with invented values.
- **U4b — the build asks the engine, not a copy** (done, this PR): `scripts/lib/blueprint-package.js` calls `validateSampleCoverage` from `@cognnitive/nn-core` and the restated rule is gone from it, so the repository build path has one implementation. The shipped `build-package.cjs` keeps a mirror (`scripts/lib/sample-coverage.mirror.js`) that `build-package-primitives.mjs` inlines in place of the engine import, failing loudly if the vendoring block is missing or duplicated; `blueprint-package.parity.test.js` pins the mirror and the parse fidelity problem for problem. New wiring test: `fails the build with the engine validator's own problem, and it reaches the caller`. A change under `skills/` forced `distribution` to `V_0-2-1` (sample renamed, both catalogs regenerated). `node scripts/verify.js`: 404/404.
T3 must confirm whether `requires.engine` already applies to blueprints (`scripts/lib/skills-commands.js:71` enforces it and `format_version` before any write). If it does, S10 reuses it; if it does not, add the field it needs — do not add a parallel `min_core`.

## Parked

- coNNtent today is declared in `manifest/source.yaml:85` with `ref_key: blueprints`, so it is visible to `status`/`update` but still ships in the shared `blueprints-v*` tag with 22 directories. Leaving that tag needs its own release key or its own library; that decision is T5's, not T1's.
- Re-extraction versioning (`V_0-2-0` → release notes from a diff against `origin`) is named, not designed.
- The landing generator (script vs template repository) is decided in shape only.

## Log

L1 (2026-11-29, user, verbatim): "Se supone que la nueva forma de estructurar los skills en core y de terceros debería hacer que un skill core fuera el que utilizan los dominios que generan skills de terceros, como content intake, para generar el blueprint. Tal vez también la utilicen los skill core, es decir, un skill que, a partir de un dominio, le quite el contenido y lo deje solo en la estructura del blueprint. Tenemos ese skill ya generado o cómo funciona todo ?"

L2 (2026-11-29): thirteen decisions locked in a grill with the maintainer; full record in Engram topic `architecture/blueprint-package-distribution` (observation #3804). Verified before locking: `metaschema.ts:108` rejects undeclared properties (so structure is never implicit in data); `skills-manager.js:1342` parses repo/ref from `distribution_url` and `:1366` reads `versions.json` (the consumer half already exists); `skills-commands.js:131` enforces `format_version` at install; `skills-manager.js:1505` and `:2880` explain why the music-bands PoC package is invisible to `status`/`update` (no `blueprint.json`, no `versions.json`).

L3 (2026-11-29): correction to the earlier proposal — `compatibility.min_core` was my invention; `requires.engine` already exists and is enforced at the same point. S10 reuses it pending T3's confirmation.

L4 (2026-11-29): the primary checkout lost 687 tracked files (`iNNfo/packages/nn-core` 534, `nn-mcp` 153) at 11:28 while this session ran; cause matches the junction-following `nn-session.mjs stop` data-loss bug recorded on 2026-10-02. Restored with `git checkout HEAD -- iNNfo/packages` (0 dirty entries after) plus `nn-session.mjs relink`, which repaired the `@cognnitive/*` links. No uncommitted work was in those paths.

L5 (2026-11-29): T0 verified, not fixed. `procedure-state.ts:129-142` already scans the packages installed under `specs/bluepriNNts/<name>/` when no scope declares the id and refuses an ambiguous one naming every candidate, so defect 9 of Engram `#3674` was fixed after the PoC measured it. New `nn-mcp/src/tools/procedure-floor.spec.ts` pins the contract (4 cases, green on the first run — characterisation, not RED-first): listing a package's procedures, resolving an id only a package declares, refusing an ambiguous id naming both packages, and refusing an unknown id. No production code changed.

L6 (2026-11-29): T1 splits into units — U1 the package manifest schema and its validator (nn-core, one parse authority), U2 the deterministic packager (tree, sha256, README render, zip), U3 the `distribution` blueprint plus its procedure document, U4 the samples builder with coverage enforcement. Each unit ships with its tests; U1 is the keystone because T2's installer reads the same validator.

L7 (2026-11-29): U1 landed. `validatePackageManifest` accepts the four-field manifest every package already ships, so the check cannot reject a pre-existing package; `toPublicManifest` strips `origin` so a renderer never receives it; `verifyPackageContents` reports `missing`, `mismatch`, `unlisted` and `no-contents`. Evidence: 10/10 new tests, validator folder 46/46, `npm run build` in nn-core clean.

L8 (2026-11-29): U2 landed. No ZIP dependency exists in the repo, so the writer is store-only and dependency-free with a fixed DOS timestamp; determinism is what `--check` compares later. Interop proven by extracting a produced archive with PowerShell `Expand-Archive` (paths and bytes intact). Evidence: 10/10 tests in `scripts/lib/blueprint-package.test.js`.

L9 (2026-11-29): U2b found while starting U3 — a blueprint package must be self-contained, so its embedded skill cannot require `scripts/lib/blueprint-package.js` from a checkout it does not have. The packager must be vendored into the skill as a generated file with a `--check` mode, the same shape as `build-core-mirrors.mjs`. U3 waits on it; shipping a skill that calls a missing script would be the broken artifact this plan exists to prevent.

L10 (2026-11-29): U2b landed, and running it end to end caught two defects that reading could not: (1) `renderReadme` used to throw on a manifest carrying `origin`, which made every normal build fail — the projection belongs inside the renderer, so a leak is impossible for any caller instead of an error only careful callers avoid; (2) the archive carries `blueprint.json` and `README.md` while `contents` did not list them, so `verifyPackageContents` would have reported both as `unlisted` and T2's installer would have rejected every legitimate package. `GENERATED_PACKAGE_FILES` now names exactly those two as expected-without-listing, and S3's delta wording says authored files. Evidence: 11/11 in `packageManifest.spec.ts`, 10/10 in `blueprint-package.test.js`, 2/2 end-to-end generator tests, archive extracted with `Expand-Archive`, `check:openspec` OK.

L11 (2026-11-29): U3 landed in a fresh session worktree off `main` (`blueprint-package-2`). Adding a blueprint to this repo is four obligations, not one, and the gate names them: `manifest/source.yaml` must declare it (Template Inventory Guard), the folder must ship `procedures/usage_procedures_NN.md` (Usage Procedure Convention), `catalog.json` must be regenerated because `check:versions` is strict there, and any hardcoded inventory count in `scripts/verify-inventory.test.js` moves (9→10 blueprints, 23→24 published). The procedure document itself is validated by `check-procedures-runnable` (40 documents green). `document-sop-runner.test.mjs` timed out under `verify:fast`'s parallelism and passed in 8.9s with `--test-concurrency=1` — the known flake class, not this change.
Note: `manifest/source.yaml` cannot be formatted by prettier (it fails to parse on pre-existing non-ASCII text), so it stays untouched by the format gate as pre-existing debt.

L12 (2026-11-29): asked why the four obligations "were already approved" but not implemented — they were never approved and never written. `docs/innfo/template-package-spec.md` documented the directory layout and said nothing about `manifest/source.yaml`, `usage_procedures_NN.md` or `catalog.json`; the knowledge lived only in gate failures. Section 6 now states all four, each with the gate that enforces it, and names the hardcoded count in `verify-inventory.test.js` as the one obligation a generator could remove.

L13 (2026-11-29): S7 corrected before writing U4. "Every conditional field exercised" was unimplementable as written: `conditional_fields` appears nowhere in `nn-core` (0 matches) and only in `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/build-field-registry.mjs`, so it is a package-local convention, not schema. The spec now enforces what the engine can judge (concept coverage, every `select` option) and exercises conditional fields only when the package declares them.

L14 (2026-11-29): T2 is PR #1066. Three gates rejected the first attempts: bundling nn-core grew skills-manager.js from 164 KB to 1.47 MB and warned about import.meta in CJS, so the bundle now carries a narrow mirror (scripts/build-package-verifier-mirror.mjs, 270 KB) and lands at 467 KB; prettier grew scripts/skills-manager.js to 207 lines and broke the strictly-under-200 guard, so it stays unformatted as it already was on main (193 lines); the generated mirror entered tsconfig.scripts.json and raised 17 type errors, so its banner carries @ts-nocheck because generated code types live in the engine. The lock record only gains source when it is set, so older records keep their exact shape.

L15 (2026-11-29): audit against origin/main. Merged: T0, U1, U2, U2b, U3, U4a, the docs section and the S7 correction (#1054, #1059); T2 (#1066, `de0efa432`) and the S12 status label (#1068, `bc5125ce`). Not started: T3 library registry (no libraries.json exists), S10 update-in-core, S13 landing, T5 coNNtent leaving the shared tag. S5 and S6 are procedure steps with no code behind them. `validateSampleCoverage` had no caller in a build path.

L16 (2026-11-29): U4b closes the last sentence of L15. The coverage rule now exists once on the workspace side: `scripts/lib/blueprint-package.js` requires `validateSampleCoverage` from `@cognnitive/nn-core` and its own `validateCoverage`/`valuesOf` are deleted, so the packager parses and the engine judges. The mirror survives only where it must — a package ships outside this workspace — as `scripts/lib/sample-coverage.mirror.js`, which `build-package-primitives.mjs` inlines over the engine import via a marked block and refuses to render when that block is absent or duplicated. Parity moved with it: `blueprint-package.parity.test.js` now pins the mirror and the markdown→shape parsing against the engine, which is what keeps the shipped copy honest instead of tautological. The wiring test (`fails the build with the engine validator's own problem, and it reaches the caller`) asserts the verdict equals the engine's and that `describeCoverageProblem` names the option the samples never exercise; a second test asserts the repository build path holds no `new Map(schema.concepts` and never requires the mirror. `build-package.cjs` had to be regenerated and committed (must-commit lane), which trips the template immutability guard: the `distribution` blueprint moves to `V_0-2-1`, its sample is renamed in place and both catalogs regenerate — the same recipe as `6082a874e`. No validator semantics, manifest contract or archive shape changed. Evidence: 33/33 in `blueprint-package.test.js`, 6/6 parity, 4/4 generator e2e, `tsc -p tsconfig.scripts.json` clean, `node scripts/verify.js` 404/404 `failure-class=none`.
