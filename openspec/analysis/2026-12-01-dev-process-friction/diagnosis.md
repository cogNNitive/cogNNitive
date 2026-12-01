---
level: 3
title: Diagnosis - why small fixes take long in cogNNitive (input to the review)
date: 2026-12-01
baseline_sha: a1a930bf77a900c8744b1557b894e6ba9adf0577
author: orchestrator (claude-opus-5-5), from an audit of ~59 T3 Code threads (2026-11-29..12-01) plus GitHub API measurements
---

# Context

One maintainer, no external users, several AI agents (Claude, Codex, OpenCode, Antigravity)
running in independent T3 Code threads, each normally in its own git worktree. The maintainer
feels the development and release process (`.agents/skills/nn-dev-development/SKILL.md`,
`.github/workflows/ci.yml`, `scripts/regen-writeback.js`) makes a few-line fix take far too
long, and suspected the CI tests. The question for this review: what should change in the
process to make small fixes fast, accepting a less defensive process where that is the price.

# Measured facts (GitHub API, 2026-12-01)

- CI duration, last 100 runs of "CI & Verify": PR success median 3.5 min (max 4.3); push to
  main success median 5.8 min (max 13.3). CI duration is NOT the bottleneck.
- 78 feature PRs merged since 2026-11-29: PR open -> merge median 15 min, p75 33, max 420.
  CI green -> merge median 4 min, p75 12; only 4 of 78 waited > 60 min after green
  (#1086 416, #1155 204, #1051 66, #1101 64).
- 19 `chore/regen` write-back PRs merged in the same window (about one per four feature PRs):
  open -> merge median 10 min, p75 21, max 376. Each needs a full PR CI and then a push CI.
- Repo settings: allow_auto_merge = true, allow_update_branch = false,
  delete_branch_on_merge = true. Ruleset 27391067: required checks verify, quality, site,
  spec-integrity, ui-smoke, `strict_required_status_checks_policy: false`, bypass_actors [].
  Ruleset 27889992: pull request required, merge method `merge` only, bypass_actors [].
  So nothing (not even the regen job) can push directly to main without a ruleset change.
- T3 Code project "cogNNitive": defaultThreadEnvMode = worktree, project `scripts: []`
  (no worktree setup script). The skill tells agents to open threads with T3 "New worktree"
  instead of `node scripts/nn-session.mjs start`, which is the only path that installs or
  links `node_modules`. Result: T3 worktrees start without dependencies or built `dist/`.
- `nn-dev-development/SKILL.md` grew from 576 lines (v3.3.0) to 622 (v3.4.0) on 2026-12-01.
  The two previous improvement attempts (PR #1093 pr-ready.mjs; PR #1148/#1150 skill v3.4
  rules) added rules and checks; none removed a step.
- Blueprint version is authored by hand in two places that must agree
  (`iNNfo/specs/bluepriNNts/<bp>/spec_NN.md` frontmatter and `<bp>/blueprint.json`), checked
  equal only by `scripts/verify-inventory.test.js`; `catalog.json` adopts it via regen; sample
  filenames embed a version too.

# Observed friction (thread audit; minutes are estimates from message timestamps)

1. Coordination latency (largest wall-clock cost, mostly BEFORE a PR exists): provider runs
   that stalled while showing `running` (4h52, 7h40, 1h18), waits for maintainer/orchestrator
   decisions (e.g. 2h for a docs-only PR), orchestrator merges that only happen on a user turn
   (the 4 outliers above).
2. Generated-artifact and version coupling: agents unsure which generated files a PR must
   commit (test-gated "must-commit" set) vs. which the regen lane writes; a one-line version
   bump fails CI because the version lives in 3-4 files (#1151); two individually green PRs
   combined into a red main (#1159; strict=false); #1117 omitted a test-gated generated file and
   left main red. A red main skips `regen` and `auto-tag`, so releases stall until a fix-forward.
3. Release write-back chain: each release cycle needs one or two `chore/regen` PRs (versions,
   then catalog `release_tag` restamp), sometimes refused as stale (#1149, #1152 x3,
   #1156/#1157, #1163/#1164).
4. Worktrees without install/dist: agents cannot run tsc/prettier/tests locally, so CI becomes
   the test runner and failures surface one CI cycle late (#1103, #1104, #1137, #1107).
5. Stale briefs/trackers: sessions dispatched for work already on main, producing tracker-only
   PRs that still pay a full CI cycle (e.g. 75 min for 13 lines). PowerShell traps (`>` writes
   UTF-16, BOM, successful `git push` exits 1) recur ~12 times.
6. Small fixes end to end without coordination problems take 6-31 min (#1120 6, #1088 11,
   #1160 14, #1154 19, #1103 25, #1137 31). The process floor is roughly 15-30 min.

# Candidate improvements (validated status in brackets)

1. Auto-merge light PRs at creation (`gh pr merge --auto --merge`) instead of waiting for the
   orchestrator/maintainer. [Weak: median green->merge is 4 min; it only removes the tail.]
2. Collapse the regen write-back chain: auto-merge `chore/regen`, or do the regeneration and
   version write-back in one step before tagging. [Confirmed; direct push needs a ruleset
   bypass actor, a security change.]
3. Single source of truth for blueprint version (derive blueprint.json/catalog from the spec)
   and one command that regenerates exactly the must-commit artifacts before push. [Confirmed.]
4. A ready worktree: a T3 project setup script running `nn-session relink` plus core/mcp build.
   [Confirmed; exact cause located.]
5. Skill diet: ~80-line light-lane quickstart, incidents moved to an appendix read only on
   failure; overlap/status checks once, not three times, for light fixes. [Confirmed.]
6. Check the brief against `git log origin/main` before dispatching a session. [Plausible.]

Explicitly not recommended: removing CI jobs (saves 1-2 min per PR, removes the net that
catches combined breakage).
