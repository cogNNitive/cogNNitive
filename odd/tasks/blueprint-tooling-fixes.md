# blueprint-tooling-fixes

Objective: fix the blueprint tooling defects found by the 2026-12-01 domain diagnosis before any `_NN` domain is migrated. Branch: `t3/blueprint-migration-tooling` (one PR per slice to `main`). Delivery: `ask-on-risk`. Runners: `node node_modules/vitest/vitest.mjs run <file>` (nn-core/nn-mcp), `node --test <file>` (scripts/skills).

## Specs

- S1 — Pin resolution (decision 1, 2026-12-01: "Por nombre base"): a model's `parent_spec` resolves by bare name (strip `_V_x-y-z`) against the version recorded in the domain lock; `blueprint_version` is historical only. Acceptance: a model pinning `coNNtent_V_0-32-6` in a domain whose lock installs coNNtent V_0-35-0 validates and resolves to V_0-35-0; nn-update repins from the lock, not only from `--catalog-file`.
- S2 — Lock path: every reader uses the path the installer writes (`<root>/specs/bluepriNNts`, `scripts/lib/blueprint-provenance.js:48`) through one shared `workspaceBlueprintsDir(root)`; tests that pin `<root>/bluepriNNts` are corrected. Readers: `nn-mcp/src/tools/check-workspace-provenance.ts:44`, `scripts/lib/provenance-link.js:50`, generated `skills/nn-preflight/scripts/lib/provenance-link-repo.generated.cjs`.
- S3 — Ancestors (decision 2: "Core / init_domain"): defiNNition/iNNfo ancestor specs are guaranteed by core — `init_domain` creates them, the installer restores missing ones, `check_domain` flags absence. `generate-canonical-registry.mjs` knows the current iNNfo version. Reproduce BLUEPRINT_UNRESOLVED with the exact `attempted:` message first.
- S4 — Dependencies (decision 3: "Campo + workspace al núcleo"): package manifest gains `dependencies` (name + version range), resolved by the installer; `workspace` joins the core set (8 → 9).
- S5 — URL installs (decision 4: "La URL es la fuente"): lock stores URL + digest; `update` re-fetches and compares digest → `current` / `outdated` / `unreachable` (today `status: unknown`, `blueprint-provenance.js:627,707-717`).
- S6 — Old per-version layout `<name>/V_x-y-z/` is migrated automatically to the current layout, including the stray `coNNtent/catalog/` and defiNNition/iNNfo installed as blueprints.
- S7 — `update` no-op: a missing blueprint dir is treated as outdated (`scripts/lib/skills-commands.js:2095`) and state is saved only when something changed (`:2242`); the lock replaces `.agents/bootstrap-state.json`.
- S8 — Release: nn-mcp + skills releases carry S1–S7 and the manifest pins the new nn-mcp.

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1, S3 (part) | inline | done locally — RED→GREEN observed; nn-core 2976/2976, nn-mcp 1077/1081 (4 = `minimist`, environmental) | PR 1 |
| T1b | S1 (nn-update repin from lock) | inline | pending | — |
| T2 | S2 | inline | pending | — |
| T3 | S3 | inline | pending | — |
| T4 | S4 | inline | pending | — |
| T5 | S5 | inline | pending | — |
| T6 | S6 | inline | pending | — |
| T7 | S7 | inline | pending | — |
| T8 | S8 | release lane (merge → regen → auto-tag) | pending | — |

## Log

- L1 (2026-12-01, user, verbatim): "asegurate que todos los cambios estan releaseados. coordinate con la sesión 9f67bf52-9002-4e1a-b644-8b1366ca40af. analiza los 8 dominios más recientemente modificados en D:\Users\lucas\Documents\_NN\ y los blueprints que ahora estan en este repo pero tienen que convertirse en blueprints independientes, haz un backup y migralos a la nueva arquitectura de blueprints"
- L2 (2026-12-01, user decision): fix the tooling first, then migrate domains; domain migrations paused. Diagnosis + PoC evidence in the handoff (PoC report in the `t3-cb4253c1` worktree `temp/poc/poc-report.md`).
- L3 (2026-12-01, user decisions 1–4): pins by bare name; ancestors guaranteed by core; `dependencies` field + `workspace` in core; URL is the update source.
- L5 (2026-12-01, evidence): reproduced on a copy of biz2dev_NN. The pin was NOT the blocker: `coNNtent_V_0-32-6` already resolved by bare name through Tier 1 (flat install), but reported the pin's version (0.32.6) instead of the installed one (0.35.0). The 10 `PARENT_RESOLUTION_FAILED` came from the machine's shared resolver cache `%TEMP%\innfo-specs`, poisoned by a 132-byte `iNNfo_V_0-7-0_NN.md` stub (parent `specs/defiNNe_V_0-1-0_NN.md`) that nn-mcp suites without `INNFO_CACHE_DIR` (`test/apply-change-persist`, `test/provenance-differential`) copied there; a missed relative parent then skipped every tier, the canonical registry included. With a clean cache biz2dev_NN resolves with 0 errors. PR 1 fixes: Tier 1 reports the installed version; a missed local ancestor falls back to the canonical registry on an exact version match (a stem match would hide a genuinely missing ancestor — `review-gate-apply` pins that); nn-core and nn-mcp vitest give every file its own cache (0 shared-cache writes over both full suites). With the poisoned cache still in place, biz2dev_NN copy: 10 → 0 resolution errors. Follow-ups: the maintainer's `%TEMP%\innfo-specs` still holds the stub (needs a cleanup decision); the WINDOWS_ONLY_SUITES (#122, #816) blamed the shared cache and may now pass on Linux (unverified).
- L4: heavy lane (S1/S4/S5 change on-disk/contract formats) → each slice carries its delta spec under `openspec/changes/<slug>/specs/`.
