---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Cross critique - neon"
---

# NN Critiques

## NN Critiques: Review of terra F1
target:: terra:F1
stance:: agree

Verified directly in the workflow rather than merely inferred: `.github/workflows/ci.yml:45-49` gives every `main` push its own `run_id`-scoped concurrency group so runs overlap, and `.github/workflows/ci.yml:550-553` runs `git fetch --no-tags origin main && git checkout --detach FETCH_HEAD` and passes that moving `HEAD` to `plan-auto-tags.js` and `push-release-tags.mjs` (`.github/workflows/ci.yml:593`). A newer `main` commit can therefore be tagged by an earlier run whose gates and `regen` tested an older tree. In addition, `.github/workflows/ci.yml:525-527` short-circuits `(github.event_name == 'workflow_dispatch' || (...))`, bypassing `verify`, `site`, `quality`, and `spec-integrity` on manual dispatch in direct contradiction to the comment at `.github/workflows/ci.yml:514-515`. One concrete addition terra missed: `publish-web` has the exact same legacy `FETCH_HEAD` checkout at `.github/workflows/ci.yml:359-363` and should likewise pin to `github.sha` (or skip when `origin/main` has moved past `github.sha`). Although this is a prerequisite safety fix rather than a speed-up, it must land before enabling auto-merge on `chore/regen` or light PRs.

## NN Critiques: Review of terra F2
target:: terra:F2
stance:: partially agree

Agree with the core recommendation: arming GitHub auto-merge on `chore/regen` eliminates the 10-minute median (376-minute max) human wait in `temp/analysis/dev-process-friction/diagnosis.md:25-26` without adding a ruleset bypass actor, while keeping required checks and the `pending != 'true'` barrier at `.github/workflows/ci.yml:528` (and major crossings remain safely held by `scripts/release/plan-auto-tags.js:252-260`). Two corrections to terra's mechanism are needed after reading the underlying helper. First, `writeBack()` already checks branch and base freshness at push time via `--force-with-lease` (`scripts/lib/regen-writeback.js:268-272`) and a post-push `tip.sha !== parent` check with retries (`scripts/lib/regen-writeback.js:285-295`), whereas `regen-writeback.js` cannot verify freshness at asynchronous merge time because `strict_required_status_checks_policy` is `false` (`.agents/skills/nn-dev-development/SKILL.md:379`); if `main` advances before `chore/regen` merges, the post-merge `regen` job (`.github/workflows/ci.yml:426-434`) catches any drift once `terra:F1` is fixed. Second, terra misses two real preconditions for arming `--auto`: never enable auto-merge when `preview.planError !== null` (`scripts/regen-writeback.js:247-248`, `scripts/lib/regen-writeback.js:437-439`), and arm `--auto` only after the idempotence check `node scripts/regen.js --check` at `.github/workflows/ci.yml:499` passes rather than inside the earlier step at `.github/workflows/ci.yml:486`.

## NN Critiques: Review of terra F3
target:: terra:F3
stance:: partially agree

Agree that `.agents/skills/nn-dev-development/SKILL.md:401` ("Merging the PR is the maintainer's call. Ask, per PR.") should become an opt-in standing authorization for eligible light-lane PRs (`.agents/skills/nn-dev-development/SKILL.md:205-217`), keeping per-PR approval for heavy changes and chained PRs (`.agents/skills/nn-dev-development/SKILL.md:402-408`). Disagree with terra's claim that arming auto-merge at PR creation conflicts with the Draft flow and current-head checks: `.agents/skills/nn-dev-development/SKILL.md:124` requires Draft only for *work-in-progress* PRs, not completed few-line fixes, and ruleset `27391067` (`.agents/skills/nn-dev-development/SKILL.md:375-380`) natively enforces all five required checks on the exact head commit before GitHub auto-merge fires. Requiring the owning thread to wait for green CI, mark Ready, and only then arm auto-merge preserves an extra agent/user wake-up turn — the exact coordination wait documented in `temp/analysis/dev-process-friction/diagnosis.md:46-49`. A finished light PR should open Ready and arm `gh pr merge --auto --merge` immediately after a single post-commit overlap check, while dropping the contradictory `behind:0` prose rule at `.agents/skills/nn-dev-development/SKILL.md:365-366` (see `N2`).

## NN Critiques: Review of terra F4
target:: terra:F4
stance:: agree

Inspecting `scripts/nn-session.mjs` confirms terra's inferred concern and exposes an even sharper blocker in candidate 4 (`temp/analysis/dev-process-friction/diagnosis.md:75`). First, `relink()` at `scripts/nn-session.mjs:478-490` loops over every registered worktree (`readWorktrees(root)`, line 480) and mutates junctions via `removeLink` + `symlinkSync` (`scripts/nn-session.mjs:317-318`) with no lock, so running it concurrently in parallel T3 worktrees really can interfere with live neighbors. Second, lines 485-489 explicitly skip any checkout lacking `node_modules` (`existsSync(join(checkout, 'node_modules')) ? ... : { checkout, missing: true }`), so running `nn-session.mjs relink` in a fresh T3 worktree does nothing at all and any subsequent build fails immediately. Meanwhile, `hydrateDependencies()` and `relinkCore()` (`scripts/nn-session.mjs:156-219, 284-323`) already implement fast per-entry junction adoption (covering both root and `skills/nn-sources`, line 102) with a local `@cognnitive` scope, but are only wired into `start()` (`scripts/nn-session.mjs:456-463`). T3's worktree setup should call a new single-checkout `nn-session.mjs hydrate` (scoped strictly to `checkoutRoot(argv)` at `scripts/nn-session.mjs:81`) to hydrate links in under a second, and either check/build `nn-core` `dist/` lazily when tests or typecheck run or opt into building it cleanly without touching siblings.

## NN Critiques: Review of terra F5
target:: terra:F5
stance:: agree

Verified against the generator scripts: `scripts/regen.js:279-284` and `scripts/lib/stale-must-commit.js:98-197` already detect stale `MUST_COMMIT` paths (`scripts/lib/artifact-lanes.js:87-160`), and `scripts/regen.js:112-129` already preserves wall-clock timestamp normalization for `test/fixtures/testlab/domaiNN_console.html`. However, there is no pre-push command that regenerates *only* stale must-commit outputs, and worse, `scripts/lib/stale-must-commit.js:53` currently tells agents `'fix: npm run regen && commit the regenerated files'` — which runs every generator (`scripts/regen.js:157-164`) and dirties lane-owned artifacts too, directly contradicting `.agents/skills/nn-dev-development/SKILL.md:288`. Exposing one command (e.g. `node scripts/regen.js --must-commit`) that regenerates only stale must-commit entries (or reverts lane-owned writes) and lists the exact paths to stage directly fixes that trap. As a follow-on, the 16-glob `MUST_COMMIT` list (`scripts/lib/artifact-lanes.js:87-160`) should also be audited to shrink it where safe: `.github/workflows/ci.yml:97-101, 263-267` already materializes derived outputs in PR CI and `.github/workflows/ci.yml:432-434` already repairs `must-commit-artifact-stale` on `main`, so non-compile-time bundles need not force PR commits at all.

## NN Critiques: Review of terra F6
target:: terra:F6
stance:: partially agree

Agree with terra's destination (make `spec_NN.md` frontmatter canonical and keep `blueprint.json` present for published consumers) — `scripts/release/blueprint-versions.js:19-21` confirms that `verifyCommit` fetches `<commit>/<path>/blueprint.json` at release/install time, so `blueprint.json` cannot simply be deleted. Two details in terra's finding need correction now that the underlying files have been verified. First, terra's citation `.agents/skills/nn-dev-development/SKILL.md:501` is the wrong layer: line 501 governs release-key versions (`package.json` / `blueprints-v*` tags), not per-blueprint `blueprint_version`. Second, terra treats single-sourcing as a potentially risky migration needing an interim manual version-update command, but inspecting `iNNfo/specs/bluepriNNts/blank/blueprint.json:1-6`, `scripts/blueprint-catalog.mjs:14`, and `scripts/verify-inventory.test.js:408-445` shows that all four fields of `blueprint.json` (`name`, `version`, `format_version`, `distribution_url`) are already 100% deterministically derived from the directory name and `spec_NN.md` frontmatter (`blueprint_version`, `spec_version`) and asserted equal by `verify-inventory.test.js`. Adding a small generator inside `regen` that writes `blueprint.json` from `spec_NN.md` (and classifying it as lane-owned so PR CI materializes it before `verify-inventory.test.js`) is low-risk and small enough to implement directly without an interim two-file bump command.

## NN Critiques: Review of terra F7
target:: terra:F7
stance:: partially agree

Agree strongly with the skill diet: `.agents/skills/nn-dev-development/SKILL.md` is 622 lines of mixed checklist, incident logs, and even unrelated product internals (`.agents/skills/nn-dev-development/SKILL.md:231-245` documents `nn-mcp` filesystem locks), and parts of its inline incident prose have already drifted out of date — `.agents/skills/nn-dev-development/SKILL.md:411-413` claims `regen` admits only one failure class (`derived-artifact-drift`) even though `.github/workflows/ci.yml:432-434` now admits `must-commit-artifact-stale` too, and `.agents/skills/nn-dev-development/SKILL.md:420-421` claims `blueprint-channels.generated.cjs` is missing from `artifact-lanes.js` even though `scripts/lib/artifact-lanes.js:186` already lists it. Moving incident history into an on-demand appendix and leading with a concise light-lane checklist directly cuts context bloat and drift. Partially disagree on terra's concrete rule to "take one overlap snapshot before editing": `scripts/pr-overlap.mjs:65-70` runs `git diff --name-only --diff-filter=d origin/main...HEAD`, which is always empty before the first commit (see `N1`). Before editing, only `nn-session.mjs status` (and checking open PR file lists) is meaningful; `pr-overlap.mjs` should run once, after committing and before pushing/opening the PR.

## NN Critiques: Review of terra F8
target:: terra:F8
stance:: agree

Verified against `.agents/skills/nn-dev-development/SKILL.md:171-178` (noting `pr-overlap` only inspects open PRs and misses recently merged work) and `temp/analysis/dev-process-friction/diagnosis.md:60-61` (stale briefs producing 75-minute tracker-only PRs). Terra's refinement of candidate 6 (`temp/analysis/dev-process-friction/diagnosis.md:79`) is right: commit subjects alone cannot prove a requested behavior is already satisfied or still intact, so a short pre-dispatch check against refreshed `origin/main` code and recent merges is strictly better and stays cheap as long as it does not become a new required artifact. Reinforce `.agents/skills/nn-dev-development/SKILL.md:254-256` alongside it: if a dispatched session discovers the requested work is already on `main`, close the thread without opening a tracker-only PR that pays a full CI cycle.

## NN Critiques: Review of terra F9
target:: terra:F9
stance:: agree

Verified against `.agents/skills/nn-dev-development/SKILL.md:329-335, 375-385`, `.github/workflows/ci.yml:11-17, 54`, and `temp/analysis/dev-process-friction/diagnosis.md:20-21, 81-82`: PR CI median is 3.5 minutes (max 4.3), which is small relative to coordination, worktree setup, and `chore/regen` wait times, and `ci.yml` keeps `merge_group` dormant so a queue remains a ruleset toggle if red-main repair cost ever warrants it. Keeping all five required checks and `strict_required_status_checks_policy: false` while removing human/setup/write-back handoffs is the right order of operations. If CI wall time becomes the floor after coordination wait is removed, `.github/workflows/ci.yml:624-634` (`ui-smoke`'s path filter) already shows how to fast-pass unaffected jobs on docs/skill-only PRs without dropping required check names.

# NN Findings

## NN Findings: N1 Remove no-op pre-edit pr-overlap check and temp/prs.json redirect
category:: refactor
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:45, .agents/skills/nn-dev-development/SKILL.md:162, scripts/pr-overlap.mjs:66, scripts/pr-overlap.mjs:78, scripts/nn-session.mjs:574
recommendation:: Remove pr-overlap.mjs from the before-first-write step (run it once after committing, or add a working-tree/explicit-paths flag), let nn-session.mjs status fetch open PRs directly via gh, and strip UTF-8 BOM in pr-overlap.mjs so temp/prs.json and cmd /c redirection are retired.
tags:: [tooling, powershell, overlap]

`.agents/skills/nn-dev-development/SKILL.md:154-165` instructs every agent to run `node scripts/pr-overlap.mjs --prs temp/prs.json` before the first write, but `scripts/pr-overlap.mjs:66` computes `git diff --name-only --diff-filter=d origin/main...HEAD`. Before the first commit (and even with uncommitted edits on disk), that diff is empty, so `pr-overlap.mjs` checks `0 path(s)` and always exits `0`, providing zero pre-edit protection. At the same time, `.agents/skills/nn-dev-development/SKILL.md:45-48, 162-164` forces every session through `New-Item temp` and `cmd /c "gh pr list ... > temp\prs.json"` purely because `scripts/nn-session.mjs:574-575` cannot invoke `gh` itself and `scripts/pr-overlap.mjs:78-85` parses JSON without stripping a UTF-8 BOM (unlike `scripts/pr-ready.mjs:64-66`), even though `scripts/pr-overlap.mjs:80-84` already calls `gh` natively when `--prs` is omitted. Removing the pre-edit no-op and eliminating the `temp/prs.json` handoff directly removes the recurring PowerShell UTF-16/BOM failures observed in `temp/analysis/dev-process-friction/diagnosis.md:61-62`.

## NN Findings: N2 Drop the prose behind:0 rule that re-imposes serial rebases
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:365, .agents/skills/nn-dev-development/SKILL.md:379, .agents/skills/nn-dev-development/SKILL.md:382, scripts/pr-ready.mjs:158
recommendation:: Remove the behind:0 readiness requirement at SKILL.md:365-366 for disjoint light PRs, rely on disjoint-from-main plus GitHub mergeability under strict=false, and enable allow_update_branch on the repository for branches that actually need syncing.
tags:: [coordination, merge, light-lane]

Ruleset `27391067` intentionally sets `strict_required_status_checks_policy: false` (`.agents/skills/nn-dev-development/SKILL.md:379`, `temp/analysis/dev-process-friction/diagnosis.md:29`) and `scripts/pr-ready.mjs:158-210` intentionally checks `disjoint-from-main` rather than `behind:0`, precisely to avoid paying a rebase plus a full 3.5-minute CI rerun on every concurrent landing (`.agents/skills/nn-dev-development/SKILL.md:331-335`). Yet `.agents/skills/nn-dev-development/SKILL.md:365-366` states that "A head behind `main` is not ready either" (`rev-list --count ... is 0`), and `allow_update_branch` is `false` (`.agents/skills/nn-dev-development/SKILL.md:382-383`, `temp/analysis/dev-process-friction/diagnosis.md:27`). Together those two rules force every open PR to manually merge `origin/main` in its worktree, push, and wait for a fresh CI cycle one PR at a time whenever any feature PR or `chore/regen` PR lands — recreating by prose the exact quadratic serialization the ruleset deliberately turned off.
