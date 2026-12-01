---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Independent analysis - neon"
---

# NN Findings

## NN Findings: F1 Collapse the chore/regen write-back PR chain and stop per-merge release churn
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: .github/workflows/ci.yml:383, .github/workflows/ci.yml:450, scripts/regen-writeback.js:180, scripts/regen-writeback.js:250, .agents/skills/nn-dev-development/SKILL.md:9, .agents/skills/nn-dev-development/SKILL.md:375, temp/analysis/dev-process-friction/diagnosis.md:25, temp/analysis/dev-process-friction/diagnosis.md:70
recommendation:: Enable `gh pr merge --auto --merge` inside `scripts/regen-writeback.js` immediately, then replace the `chore/regen` PR round-trip with a scoped GitHub App bypass actor (or decouple releases from every merge while there are no external users).
tags:: [release, ci, rulesets, yagni]

Every release-bearing merge to `main` currently pays a double-PR, triple-CI tax: feature PR CI (3.5 min), push-to-`main` CI that opens or force-pushes `chore/regen` and skips `auto-tag` (5.8 min), a full PR CI on `chore/regen` (3.5 min) plus a manual merge wait (10 min median, 21 min p75, 376 min max across 19 `chore/regen` PRs in `diagnosis.md`), and a second push-to-`main` CI before `auto-tag` and `release` finally run (5.8 min). Force-pushing `chore/regen` on concurrent merges also resets its checks and causes repeated stale-PR merge refusals.

Two layers of over-engineering drive this cost for a solo maintainer with no external users (`SKILL.md:9`):

1. **Zero bypass actors on a solo repo (`SKILL.md:375-385`, `ci.yml:388-395`).** Rulesets 27391067 and 27889992 have `bypass_actors: []`. Because Actions cannot push to `main`, CI already stores a broad maintainer PAT (`secrets.REGEN_PR_TOKEN`, `ci.yml:450, 485`) just to open `chore/regen` as a human author — yet `scripts/regen-writeback.js:180-200, 250-262` never enables GitHub auto-merge on that PR even though `allow_auto_merge` is already `true` (`diagnosis.md:27`).
2. **Per-merge semver releases with no external users.** Every wave bumps `package.json`, rewrites `package-lock.json`, rebuilds bundles with the new version, and cuts tags (`scripts/regen-writeback.js:99-104`), guaranteeing continuous base-branch drift under every open agent branch.

**Verdict on diagnosis.md Candidate 2: Agree and refine into two stages.**
- **Stage 1 (immediate, zero ruleset change):** Have `scripts/regen-writeback.js` run `gh pr merge <number> --auto --merge` right after creating or updating `chore/regen` (lines 250-262). This eliminates the 10-376 min human wait on all `chore/regen` PRs immediately while keeping branch protection intact.
- **Stage 2 (target, worth the solo-maintainer trade):** Replace `REGEN_PR_TOKEN` with a repo-scoped GitHub App installed only on this repo and listed as the sole `bypass_actor` on rulesets 27391067 and 27889992 (narrower and safer than a long-lived personal token). Let `regen` assert `node scripts/regen.js --check`, push the deterministic commit directly to `main`, and hand its SHA to `auto-tag` in the same workflow run — deleting the entire `chore/regen` PR loop and halving CI runs per release. Alternatively (stronger YAGNI cut while there are zero external users), stop auto-bumping versions and tagging on every merge and trigger `regen` + `auto-tag` on demand via `workflow_dispatch` or a nightly batch.

## NN Findings: F2 Auto-merge light-lane PRs at creation and drop per-PR manual merge approval
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:349, .agents/skills/nn-dev-development/SKILL.md:375, .agents/skills/nn-dev-development/SKILL.md:398, temp/analysis/dev-process-friction/diagnosis.md:20, temp/analysis/dev-process-friction/diagnosis.md:46, temp/analysis/dev-process-friction/diagnosis.md:68
recommendation:: Enable `gh pr merge --auto --merge` at PR creation for light-lane PRs that passed local checks and overlap checks, reserving manual merge for heavy-lane, Draft, and UI-approval PRs.
tags:: [workflow, auto-merge, coordination, yagni]

`SKILL.md:401` requires human/orchestrator approval for every single merge ("Merging the PR is the maintainer's call. Ask, per PR."), and `SKILL.md:349-366` adds a manual `pr-ready.mjs` gate before each merge. Together with `chore/regen`, that turned 3 days of work into ~97 manual merge turns (`diagnosis.md:22-26`).

**Verdict on diagnosis.md Candidate 1: Refine — reject the `[Weak]` assessment.** `diagnosis.md:68-69` dismisses Candidate 1 because median green-to-merge is 4 min, but its own measurements show why that understates the true cost:
- With PR CI at 3.5 min median (`diagnosis.md:20`), a 4 min median (12 min p75) wait after green is **53%-77% of total post-PR time**, plus 4 outliers waiting 64-416 min (`diagnosis.md:23-24`) solely because orchestrator merges only happen on a user turn (`diagnosis.md:48`).
- Every extra minute a green PR sits unmerged widens the window for another parallel agent branch to drift or collide on a shared file.
- `pr-ready.mjs` (`SKILL.md:349-361`) mostly duplicates guarantees GitHub's rulesets already enforce (`not-draft` and all 5 required checks on HEAD). Its third check (`disjoint-from-main`) tries to emulate strict branch-up-to-date checking in userland even though the ruleset deliberately sets `strict_required_status_checks_policy: false` (`SKILL.md:379`) and still did not prevent combined breakage (#1159, `diagnosis.md:52-53`).

For a solo maintainer accepting a slightly less defensive process, letting light-lane agents arm `gh pr merge --auto --merge` when opening a Ready PR (once local focused tests and `pr-overlap` are clean) removes ~80 manual merge interrupts per 3-day sprint without weakening any of the 5 required CI checks. Keep manual merge (open as Draft or omit `--auto`) only for the 4 heavy-lane cases (`SKILL.md:207-214`), UI changes awaiting screenshot approval (`SKILL.md:519-524`), and PRs where local typecheck could not run (`SKILL.md:259-263`).

## NN Findings: F3 Bootstrap T3 Code worktrees automatically so agents verify locally instead of using CI
category:: improvement
impact:: high
effort:: medium
risk:: low
evidence:: inferred
code_ref:: .agents/skills/nn-dev-development/SKILL.md:55, .agents/skills/nn-dev-development/SKILL.md:100, .agents/skills/nn-dev-development/SKILL.md:115, .agents/skills/nn-dev-development/SKILL.md:259, .agents/skills/nn-dev-development/SKILL.md:316, temp/analysis/dev-process-friction/diagnosis.md:32, temp/analysis/dev-process-friction/diagnosis.md:58, temp/analysis/dev-process-friction/diagnosis.md:75
recommendation:: Register a T3 `runOnWorktreeCreate` project script that runs an idempotent `node scripts/nn-session.mjs bootstrap` command to provision dependencies safely and build `nn-core` and `nn-mcp` `dist/`.
tags:: [worktree, tooling, feedback-loop]

`SKILL.md:55-58` directs T3 Code sessions to use T3's native "New worktree" instead of `node scripts/nn-session.mjs start`, while `diagnosis.md:32-35` reports that the T3 project has `scripts: []` (no worktree setup script). As a result, every T3 worktree starts without `node_modules` or built `dist/` outputs. Agents then push blind and discover trivial `tsc`, `prettier`, and unit-test failures one full CI cycle late (#1103, #1104, #1137, #1107 in `diagnosis.md:58-59`; `SKILL.md:115-119, 259-267`), turning a 1-second local check into an extra 5-15 minute push/CI round-trip.

**Verdict on diagnosis.md Candidate 4: Refine.** Agree with the root cause, but the proposed command ("running `nn-session relink` plus core/mcp build") has two traps documented in `SKILL.md`:
1. `SKILL.md:105-111` describes `nn-session relink` as repairing `@cognnitive/*` links inside worktrees, whereas a brand-new T3 worktree has no `node_modules` directory at all (`diagnosis.md:34-35`).
2. `SKILL.md:317-322` documents that a directory junction to the primary checkout's `node_modules` crashes `tsup` (#875) and caused five checkouts to share one core build (`SKILL.md:107-109`).

The T3 `runOnWorktreeCreate` setup script should therefore call a single idempotent `bootstrap` entrypoint (extracted from `nn-session start`) that provisions per-entry dependencies safely (or runs `npm ci --prefer-offline` if junctioned `node_modules` still breaks `tsup`), points `@cognnitive/*` strictly at the current worktree, and builds `nn-core` and `nn-mcp` `dist/`. Verify that `tsc`, `prettier`, `vitest`, and `tsup` all succeed in a freshly created T3 worktree before adopting it. (Evidence is marked `inferred` because `scripts/nn-session.mjs` and the T3 project config were outside this review's read list; the failure modes in `SKILL.md` are directly verified.)

## NN Findings: F4 Eliminate the split MUST_COMMIT artifact tier and derive blueprint versions from one source
category:: refactor
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: .github/workflows/ci.yml:93, .github/workflows/ci.yml:260, .github/workflows/ci.yml:409, .github/workflows/ci.yml:620, .agents/skills/nn-dev-development/SKILL.md:22, .agents/skills/nn-dev-development/SKILL.md:284, .agents/skills/nn-dev-development/SKILL.md:520, temp/analysis/dev-process-friction/diagnosis.md:39, temp/analysis/dev-process-friction/diagnosis.md:50, temp/analysis/dev-process-friction/diagnosis.md:73
recommendation:: Derive `blueprint.json` and `catalog.json` versions from `spec_NN.md` frontmatter, and move all reproducible generated artifacts out of `MUST_COMMIT` so feature PRs commit hand-written sources only.
tags:: [artifacts, ci, versioning, yagni]

The process currently contradicts itself on who owns generated files, creating the exact merge conflicts and CI failures it was redesigned to avoid (`SKILL.md:22-28`):
- `ci.yml:93-101` (`verify`) and `ci.yml:260-267` (`quality`) already run `node scripts/regen.js && node scripts/blueprint-catalog.mjs` in-workspace on every feature PR ("Feature PRs carry hand-written sources only; derived artifacts (bundles, mirrors, catalog, TestLab console fixture, docs master) belong to `chore/regen` on `main`"). `ci.yml:620-652` (`ui-smoke`) likewise exports the TestLab console from source on the PR ("The export no longer travels in a PR"). Furthermore, `ci.yml:409-434` now admits `must-commit-artifact-stale` into `regen` on `main`.
- Yet `SKILL.md:290-303` and `SKILL.md:520-524` still tell agents that 15+ globs in `MUST_COMMIT` — explicitly including `nn-console.bundle.js`, `test/fixtures/testlab/domaiNN_console.html`, and `skills-manager.js` — must be regenerated and committed on every feature PR, and `regen.js --check --stale-must-commit` fails PRs that omit them.

Keeping a split `MUST_COMMIT` vs. lane-owned regime forces agents on a 3-line fix to guess which mirrors exist (`SKILL.md:418-421`), rebuild bundles in worktrees, collide on generated blobs (causing silent "no CI on conflicting PR" stalls per `SKILL.md:130-140`), and still break `main` when two green PRs compose (`ci.yml:411-414`).

**Verdict on diagnosis.md Candidate 3: Refine (split decision).**
- **Blueprint version single source of truth: Agree.** Requiring manual edits to both `spec_NN.md` frontmatter and `blueprint.json` (`diagnosis.md:39-42`, #1151) is pure accidental complexity. Generate `blueprint.json`'s version (and `catalog.json`) from `spec_NN.md` inside `regen`.
- **"One command that regenerates exactly the must-commit artifacts before push": Reject in favor of eliminating `MUST_COMMIT`.** Automating pre-push commits of generated blobs preserves the root cause of branch-to-branch build-output collisions. Because `ci.yml` already materializes derived artifacts in `verify`, `quality`, and `ui-smoke` and repairs staleness in `regen`, audit `scripts/lib/artifact-lanes.js` (not read in this review) and move every reproducible generated file out of `MUST_COMMIT` so feature PRs never commit generated outputs. Only if an artifact truly cannot be reproduced in CI should it remain in a tiny residual `MUST_COMMIT` list.

## NN Findings: F5 Fix auto-tag running after a failed regen or failed manual gates, and skip redundant publish-web runs
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: .github/workflows/ci.yml:320, .github/workflows/ci.yml:356, .github/workflows/ci.yml:513, .github/workflows/ci.yml:521, scripts/regen-writeback.js:225
recommendation:: Require `!cancelled()`, `needs.regen.result == 'success'` on push, and all four gate jobs on `workflow_dispatch` in `auto-tag`, and add `needs.regen.outputs.pending != 'true'` to `publish-web`.
tags:: [ci, release, bug]

Direct inspection of `.github/workflows/ci.yml` reveals three concrete workflow defects that both waste CI minutes and risk cutting bad release tags:

1. **`auto-tag` runs even when `regen` fails (`ci.yml:521-528`).** Because `auto-tag` uses `always()` and checks `needs.regen.outputs.pending != 'true'` without checking `needs.regen.result == 'success'` (or `!cancelled()`), any `regen` failure before `writeOutputs` (`ci.yml:469` missing `REGEN_PR_TOKEN`, `scripts/regen-writeback.js:225-229` exhausted retries, or a crash during `npm ci` / `regenerate()`) leaves `needs.regen.outputs.pending` as `""`. In GitHub expressions `"" != 'true'` evaluates to `true`, so `auto-tag` executes and tags a commit whose version bump and derived artifacts were never written.
2. **`workflow_dispatch` bypasses all four quality gates in `auto-tag` (`ci.yml:525-527`).** The comment at `ci.yml:514-515` states "On a manual run the other gates still have to be green; only `regen` is legitimately absent." However, the actual condition reads `(github.event_name == 'workflow_dispatch' || (needs.verify.result == 'success' && ...))`, which short-circuits to `true` on `workflow_dispatch` even when `verify`, `site`, `quality`, or `spec-integrity` failed.
3. **`publish-web` runs twice per release wave and contends with `release` (`ci.yml:320-342`).** `publish-web` checks `needs.regen.result == 'success'` (`ci.yml:328`) but omits `needs.regen.outputs.pending != 'true'`. On every feature merge that spawns `chore/regen`, `publish-web` performs a fresh `fetch-depth: 0` checkout, `npm ci`, `npm run build:docs`, and push to `cogNNitive-web` with pre-regen artifacts (`ci.yml:356-374`), only to run the entire job again minutes later when `chore/regen` merges. Worse, `publish-web` shares the single-pending-slot concurrency group `publish-cognnitive-web` with `release (<tag>)` (`ci.yml:331-342`), where an unnecessary docs push can evict a pending release leg.

Fix `auto-tag`'s `if:` to require `!cancelled()`, all four gate jobs (`verify`, `site`, `quality`, `spec-integrity`) on both `push` and `workflow_dispatch`, and `(github.event_name == 'workflow_dispatch' || (needs.regen.result == 'success' && needs.regen.outputs.pending == 'false'))`. Add `needs.regen.outputs.pending != 'true'` to `publish-web`.

## NN Findings: F6 Cut SKILL.md to an 80-line operational quickstart and move postmortems and product rules out
category:: refactor
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:1, .agents/skills/nn-dev-development/SKILL.md:85, .agents/skills/nn-dev-development/SKILL.md:191, .agents/skills/nn-dev-development/SKILL.md:231, .agents/skills/nn-dev-development/SKILL.md:411, .agents/skills/nn-dev-development/SKILL.md:604, .github/workflows/ci.yml:403, temp/analysis/dev-process-friction/diagnosis.md:36, temp/analysis/dev-process-friction/diagnosis.md:77
recommendation:: Split `SKILL.md` into an ~80-line runbook for the happy path and a sibling `TROUBLESHOOTING.md` read only on failure, removing stale contradictions and misplaced product rules.
tags:: [skill, documentation, yagni, ergonomics]

`SKILL.md` has grown to 622 lines / 48.6 KB (`diagnosis.md:36`) and is loaded into context at the start of every single session, even for a 3-line fix. Because every past incident was appended as a new rule or war story (over 20 dated "Measured/Observed" narratives inline in the workflow steps), the document now actively slows down and misleads agents:

- **Stale contradictions inside the file and against `ci.yml`:** `SKILL.md:411-413` claims `regen` is admitted for "exactly one class, `derived-artifact-drift`", directly contradicting `ci.yml:403-434`, which admits both `derived-artifact-drift` and `must-commit-artifact-stale`. `SKILL.md:85` prescribes `git checkout -- <path>` for recovery, while `SKILL.md:604-606` warns that `CC Safety Net` blocks `git checkout HEAD -- <path>` even for one file. `SKILL.md:290-303` and `SKILL.md:523` contradict `ci.yml:93-101` and `ci.yml:621-623` on whether PRs commit generated bundles/exports.
- **Unrelated product architecture in the process skill:** `SKILL.md:231-246` ("A lock in the product is a contract, not a file") specifies `nn-mcp` filesystem lock payload and timeout semantics inside the "Pick the lane" section. That belongs in `nn-mcp` documentation or tests, not in every session's startup prompt.
- **Redundant ceremony on light fixes:** `SKILL.md:45-48`, `161-165`, `191-193`, and `399-400` instruct agents to run the 3-command overlap/status sequence up to three or four times per change (start, before first write, before push, before merge), even though `SKILL.md:171-178` admits `pr-overlap` only sees open PRs and already produced two false cleans in 20 minutes.

**Verdict on diagnosis.md Candidate 5: Agree and refine.** Shrink `SKILL.md` to ~80-100 lines containing only: (1) light-lane 5-step path (verify worktree, one pre-edit status/overlap check, edit + local test/prettier, push + PR with `--auto --merge`, done), (2) the 4 heavy-lane triggers, and (3) a one-line pointer to `TROUBLESHOOTING.md` for rare recovery playbooks (stuck GitHub PRs, orphan worktrees, `sweep` gates, manual release re-runs, PowerShell quirks). Relocate `SKILL.md:231-246` to `nn-mcp` docs/tests and delete obsolete history (`openspec/claims/`, pre-#992 `GITHUB_TOKEN` PRs, `skills-v5.0.0`).

## NN Findings: F7 Eliminate the PowerShell temp/prs.json ceremony by fetching PRs inside the Node scripts
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:45, .agents/skills/nn-dev-development/SKILL.md:161, .agents/skills/nn-dev-development/SKILL.md:179, .agents/skills/nn-dev-development/SKILL.md:609, temp/analysis/dev-process-friction/diagnosis.md:61
recommendation:: Have `scripts/nn-session.mjs status` and `scripts/pr-overlap.mjs` invoke `gh pr list` directly in UTF-8 via `execFileSync` by default (keeping `--prs <file>` only as an offline override) and expose one combined check command.
tags:: [tooling, powershell, ergonomics]

`SKILL.md:45-48` and `161-165` require every session on Windows to run four brittle shell steps just to check neighbours:
1. `New-Item -ItemType Directory -Force temp | Out-Null` (otherwise the redirect fails with `ENOENT`),
2. `cmd /c "gh pr list --state open --json number,headRefName,files > temp\prs.json"` (wrapped in `cmd /c` solely because PowerShell `>` writes UTF-16 and makes `pr-overlap.mjs` exit 2 with `Unexpected token`, `SKILL.md:179-182`),
3. `node scripts/nn-session.mjs status --prs temp/prs.json`,
4. `node scripts/pr-overlap.mjs --prs temp/prs.json`.

`diagnosis.md:61-62` reports PowerShell encoding/redirect traps recurring ~12 times across recent threads. Documenting a `cmd /c` workaround across four places in `SKILL.md` is treating a tool defect as a prompt-engineering problem. Calling `execFileSync('gh', ['pr', 'list', '--state', 'open', '--json', 'number,headRefName,files'], { encoding: 'utf8' })` directly inside Node (with `--offline` or `--prs <file>` as optional overrides for tests) eliminates the `temp/` directory prerequisite, eliminates the UTF-16/BOM trap completely, and collapses the 4-command ritual into a single one-liner (`node scripts/nn-session.mjs check`) that runs both neighbour-worktree status and open-PR overlap in one call.

## NN Findings: F8 Gate session dispatch on origin/main, drop tracker-only PRs, and add a stalled-thread timeout
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: inferred
code_ref:: .agents/skills/nn-dev-development/SKILL.md:251, temp/analysis/dev-process-friction/diagnosis.md:46, temp/analysis/dev-process-friction/diagnosis.md:60, temp/analysis/dev-process-friction/diagnosis.md:79
recommendation:: Check `git log origin/main` before dispatching a brief, forbid opening tracker-only PRs when a task is already on `main`, and interrupt light-fix threads stalled with no writes for more than 20 minutes.
tags:: [coordination, trackers, orchestration]

`diagnosis.md:46-49` identifies pre-PR coordination latency as the single largest wall-clock cost: provider runs that stalled while still reporting `running` (1h18, 4h52, 7h40), waits for maintainer/orchestrator decisions (2h for a docs-only PR), and sessions dispatched from stale briefs whose fix was already on `main` — which then produced 13-line tracker-only PRs (`odd/tasks/<feature>.md`) that still paid a full 5-check CI cycle and merge wait (75 min, `diagnosis.md:60-61`).

**Verdict on diagnosis.md Candidate 6: Agree and refine.** Checking `git log origin/main` (and open PRs) before dispatching a session is cheap and catches stale briefs upfront, but two additional operational rules are needed to close the observed gap:
1. **No standalone tracker-only PRs.** `SKILL.md:251-256` already notes that small changes need no tracker and that `odd/tasks/<feature>.md` is a single-writer conflict surface. Extend this rule explicitly: if an agent discovers its brief is already satisfied on `origin/main`, it must stop and report "already landed" without opening a PR. Either record tracker closure inside the code PR that closes the slice (as `SKILL.md:254-255` intends) or move ephemeral progress tracking to GitHub Issues so updating status never pays a CI + merge cycle.
2. **Stalled-thread watchdog for the orchestrator.** Candidate 6 alone does not address the 1h18-7h40 stalled provider runs (`diagnosis.md:46-47`). For light-lane threads, set an explicit orchestrator check-in threshold (e.g., 20-30 minutes with no file writes or commit): interrupt and restart or switch provider rather than letting a hung `running` thread block a fix for hours. (Evidence is marked `inferred` because the stalled-thread and tracker-PR timings come from `diagnosis.md`'s thread audit rather than direct log inspection.)

## NN Findings: F9 Remove dead CI branches and triggers and fix ui-smoke and regen-writeback drift
category:: refactor
impact:: low
effort:: low
risk:: low
evidence:: verified
code_ref:: .github/workflows/ci.yml:6, .github/workflows/ci.yml:11, .github/workflows/ci.yml:105, .github/workflows/ci.yml:629, .agents/skills/nn-dev-development/SKILL.md:439, scripts/regen-writeback.js:109
recommendation:: Delete the unreachable `refs/heads/session/` `--fast` branch and dormant `merge_group`/`dev` triggers in `ci.yml`, add `scripts/console-views.mjs` to `ui-smoke`'s diff filter, and fix the stale `GITHUB_TOKEN` comment in `scripts/regen-writeback.js`.
tags:: [ci, yagni, cleanup, drift]

Four small pieces of dead code and silent drift remain in the workflow and write-back script:

1. **Unreachable `--fast` tier in `verify` (`ci.yml:105-110`).** Line 110 passes `--fast` when `startsWith(github.ref, 'refs/heads/session/') && github.event_name == 'push'`, but `on.push.branches` (`ci.yml:8`) only lists `[main, dev]`. That branch can never trigger.
2. **Dormant YAGNI triggers (`ci.yml:6-8, 11-17`).** `merge_group:` is kept for a merge queue that `SKILL.md:333-335` explicitly rejected for a solo maintainer, and `dev` is marked temporary ("stays only until the branches still based on it have landed"). If no `dev`-based branches remain, drop both to keep `ci.yml` truthful.
3. **Missing console source path in `ui-smoke` (`ci.yml:629` vs `SKILL.md:439`).** `SKILL.md:439` lists `scripts/console-views.mjs` as a `nn-console` source path, but `ui-smoke`'s `git diff --quiet` path filter at `ci.yml:629` only watches `test/ui`, `test/fixtures/testlab`, `iNNfo/specs/bluepriNNts/console`, `scripts/export-console.mjs`, and `.github/workflows/ci.yml`. A PR editing only `scripts/console-views.mjs` skips `ui-smoke` completely.
4. **Stale token comment in `scripts/regen-writeback.js:109`.** The JSDoc comment for `gh()` still states `` `GH_TOKEN` comes from the workflow (`secrets.GITHUB_TOKEN`) ``, whereas `ci.yml:485` passes `secrets.REGEN_PR_TOKEN` specifically because `GITHUB_TOKEN` deadlocks the write-back PR (`scripts/regen-writeback.js:152-154`). Correcting the comment prevents a future refactor from reintroducing the deadlock.
