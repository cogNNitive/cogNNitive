# Code audit 2026-11-28: bugs, security, compat removal

Objective: implement the batched plan that came out of the 2026-11-28 full code audit, after it was checked against origin/main 050b4ccb2. Branches: `session/ar-{gates,core,mcp,skills,sources,hygiene}`, one worktree and one PR each. Delivery: one PR per unit; merging is the maintainer's call (no merges by the agent). Runner: vitest (`node node_modules/vitest/vitest.mjs run <file>`), `node --test` for scripts.

## Specs

- S1 Gates fail when they cannot check. `check-spec-version.mjs` resolves a spec URL on posix and on Windows and reports a URL whose file is missing (not only its parent directory). Test with a broken URL. (`verify.js` missing-file skip is deferred: the release thread owns `verify.js`.)
- S2 `migrate-domain.js --import-as-source` refuses a new domain directory inside the old one.
- S3 The constructed frontmatter emit in `nn-core/src/parser/serializer.ts` escapes values. A title containing `"` survives a mutation round trip.
- S4 `loadState` in `scripts/lib/skills-commands.js` does not turn an unparseable state file into an empty state that the next save writes over.
- S5 `nn-sources --unlink` deletes only the exact source it names, asks for `--yes`, and never matches by substring (`--unlink .md` must not delete `assets/`).
- S6 Engine-step parameters cannot inject shell syntax: newline, carriage return and option injection are refused or quoted, with tests.
- S7 The changeset lock has no window where a live, just-created lock counts as breakable. A contention test exercises it.
- S8 `procedure_record action:run` claims before it spawns. Lock contention returns `RUN_BUSY`, and a child is never left running untracked.
- S9 `hydrate_blueprint`, `saveSpecOnce` and package hydration refuse names with path segments or `..`, and confine `target_dir` to the domain root.
- S10 URL fetches (`validate_knowledge_url`, `webImport`) have a timeout, a byte cap and a scheme check, and they refuse link-local and metadata addresses.
- S11 The blueprint write policy fails closed when a model's declared blueprint cannot be resolved.
- S12 Remove backwards-compat code. User's request (L1): "sobre todo, identificando fallbacks o código específico de retrocompatibilidad y basura que se pueda borrar". The units are: nn-mcp parameter aliases and no-op params; nn-core legacy shims (FOLDER, `specification_version`/`parent`, V_0-3-0 branches, `# NN Models`, `mergeKnowledge`, test-only exports); skills legacy state migrations and retired-pin handling; dead nn-sources modules and CLI aliases. Excluded until #1022/#1023 land: `canonical-registry.ts`, `nature.ts`, `nn-core/src/console/**`, `export-console.mjs`, `console-views.mjs`, `test/fixtures/testlab/**`.
- S13 Repo hygiene: unused files, dead references, stale docs and paths. The `.gitignore` and CI items are deferred to the release thread.
- S14 Consolidation where it removes duplication without a contract change: semver helpers, the frontmatter regex, `isPrimaryCheckout`, and mojibake in console strings.

## Tasks

- [x] T1 S1,S14 (scripts part), dead scripts: delegated (parallel unit). PR #1033, merged c8d06d02
- [x] T2 S3,S7,S12 (nn-core): delegated (parallel unit). PR #1036, merged 2da48c06
- [x] T3 S6,S8,S9,S10 (mcp),S11,S12 (nn-mcp): delegated (parallel unit). PR #1040, merged bfbc4b19
- [x] T4 S4,S12 (skills-commands, preflight state): delegated (parallel unit, kept small to land early). PR #1034, merged 2ca69d0b
- [x] T5 S2,S5,S10 (webImport),S12 (nn-sources): delegated (parallel unit). PR #1032, merged d5902f0b
- [x] T6 S13: inline. PR #1035, merged 235675bd
- Deferred: verify.js missing-file gate, the CI `dev` trigger and `--fast` condition, `.gitignore` rules, `freshness.js`/`check-integrity.js`/`stage-mcp-bundle.mjs` (wired through `package.json` scripts or CI), the registry aliases, `testlab/artifacts`, the `upgrade-available` -> `update-available` rename (spans every package; after the units land), the `apply-change.ts` split and `__matrix_defs`.

## Log

- L1 2026-11-28 user: "Auditoría completa del código, buscando errores, bugs y posibles mejoras y consolidaciones de código, y también, sobre todo, identificando fallbacks o código específico de retrocompatibilidad y basura que se pueda borrar"
- L2 2026-11-28 user: "Analiza todas las respuestas, toda la conversación completa, y transformala en un plan de corrección, de mejoras en implementación, de mejoras y corrección de bugs, priorizado por lotes en función de: el riesgo, cantidad de código que tengan que escribir, el riesgo que supongan respecto a cosas que se puedan romper, el valor que aportan"
- L3 2026-11-28 user: "Implementa lo todo hasta el final, tú solo, sin preguntarme, porque no voy a estar"
- L4 The audit ran on a primary checkout 349 commits behind origin/main. This plan only keeps items re-checked on 050b4ccb2. Already fixed upstream: reachability/spec-backup, the yaml-parser duplicate, the docsify-sidebar/strip-badge/fold-browser scripts, frozen_blueprints, the openspec archive, the path-guard unification, the hydrate downloads.
- L5 The orchestrator gave ownership rules, which win over this plan: verify.js, ci.yml, .gitignore, pre-push-check.js, nn-session.mjs, the dev SKILL.md and the root package.json scripts belong to the release thread. The console/registry/testlab files belong to #1022/#1023. ar-skills owns skills-commands.js and lands early. No merges.
- L6 Decisions taken without the user (authorized by L3):
  - Manifest fallback URLs stay. They are network resilience, not compat.
  - Loopback and private hosts stay fetchable for local dev; link-local and metadata addresses are refused.
  - The write policy fails closed only when a declared blueprint cannot be resolved.
  - MCP alias removal is a contract change, so it gets a delta spec under openspec/changes.
  - `matrix.ts` / `__matrix_defs` wait for the sparse-matrix work.
- L7 2026-11-29 Results:
  - Audit claims that were wrong when re-checked:
    - `matrix.ts` is called by the parser, but nothing reads `__matrix_defs`; it is deferred.
    - `fileRev` was already guarded.
    - S11 already refused writes, but untyped; it now returns `WRITE_POLICY_UNRESOLVED`.
    - `check-usage-procedure` already imported `readFrontmatter`.
    - The 7 semver copies differ on bad input, so they were not unified.
  - Kept because live consumers exist:
    - `specification_version` (nn-mcp tests and openspec/decisions/legacy-format-tolerance-stays-inline.md);
    - `parent:` (every Level-1 spec);
    - the `type:: model` alias (domaiNN spec);
    - `# NN Models` (nn-mcp workspace-sync fixtures);
    - `process-images.js` (visual-catalog procedure);
    - the manifest fallback URLs (L6).
  - CI-only failures fixed on the way:
    - a trailing `\` after a spec URL (Windows join hid it);
    - a literal U+FEFF in a regex (eslint);
    - test-gated core mirrors;
    - a workspace blueprint bump needing blueprint.json, template_version and catalog lines.
- L8 Still pending, needs owner or a free surface:
  - verify.js missing-file gate (`provenance.js` entry) and the CI `dev` trigger / `--fast` condition: owned by the release thread.
  - registry aliases, `console/element-hash.ts` unused param, and `test/fixtures/testlab/artifacts/`: after #1023 lands.
  - `upgrade-available` -> `update-available` rename across packages, and `lineage-audit` `updateStatus` / `domain-audit` `# NN Models` in nn-preflight.
  - preflight's `.cogNNitive/mcp-bundle.js` fallback (nothing writes it; `skill-locations.md` names a missing `update-mcp.js`).
  - `freshness.js` / `check-integrity.js` / `stage-mcp-bundle.mjs` (wired by package.json scripts).
  - the `apply-change.ts` split (only at the rollback seam) and canonical-JSON / walker consolidation.
- L9 2026-11-29 Orchestrator close-out. All six units are landed: #1032 `d5902f0b`, #1033 `c8d06d02`, #1034 `2ca69d0b`, #1035 `235675bd`, #1036 `2da48c06`, #1040 `bfbc4b19`. Verified against `origin/main` rather than the PR text: S6 (`OPTION_WORD` / `SHELL_SAFE` refusal in `procedure-record.ts`), S8 (`RUN_BUSY` claim in `server.ts`), S9 + S11 (`WRITE_POLICY_UNRESOLVED` in `apply-change.ts`), S10 (`safe-fetch.ts`: scheme refusal, link-local and metadata refusal, redirect cap, 5 MB body cap, 15 s timeout), and the S12 delta spec (`openspec/changes/mcp-single-param-names`) are all present. T3 was still unticked in the tracker purely because the tracker commit predated its own merge; corrected here. Residual items stay as listed in L8 and are explicitly not part of this audit. One environment follow-up found while re-running the suite is filed as #1042.
- L-queue (2026-12-05, queue unification): the Deferred line is now issues #1304 (apply-change.ts split), #1305 (nn-core leftovers) and #1306 (repo hygiene). Already done on main, no issue: verify.js missing-file gate, CI dev trigger and --fast, freshness/check-integrity/stage-mcp-bundle wiring.
