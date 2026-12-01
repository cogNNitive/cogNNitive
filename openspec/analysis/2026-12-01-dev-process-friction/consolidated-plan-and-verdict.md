---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Consolidated plan and verdict - dev-process-friction"
date: 2026-12-01
baseline_sha: a1a930bf77a900c8744b1557b894e6ba9adf0577
roster:
  - terra: codex / gpt-6.1-terra (reasoningEffort high)
  - neon: antigravity / gemini-4-neon (thought_level high)
  - consolidator: claude-opus-5-5
single_provider_panel: false
estimate: "~$0.32 + gemini-4-neon (unknown price); not measured"
---

# Verdict

The process is safe but pays its safety in the wrong places. CI time is small (3.5 min PR median);
the cost of a few-line fix comes from human/orchestrator handoffs (per-PR merge approval, a
`chore/regen` PR per release), worktrees that start without dependencies, and a 622-line skill whose
rituals include checks that cannot detect anything (pre-edit `pr-overlap`) or that contradict the
ruleset (`behind:0`). Before automating more merges, two real release-guard defects must be closed:
`auto-tag` can tag after a failed `regen`, and both `auto-tag` and `publish-web` act on whatever
`origin/main` is at run time rather than the SHA the run tested.

# Vote table

| Finding | terra | neon | Consolidator check |
|---|---|---|---|
| terra:F1 tag the tested SHA | author | agree | verified ci.yml:549-552 fetches current main; concurrency per run_id (ci.yml:44-48) |
| terra:F2 auto-merge chore/regen | author | partially agree | agree; arm after ci.yml:499 check |
| terra:F3 standing light-lane merge authorization | author | partially agree | agree; arming point disputed |
| terra:F4 prepare T3 worktrees | author | partially agree | verified: `relink` skips checkouts with no node_modules (nn-session.mjs:485-489) |
| terra:F5 one must-commit regen command | author | agree | verified: stale-must-commit.js:53 says `npm run regen` (all generators) |
| terra:F6 single version authority | author | partially agree | verified: blueprint.json fields all asserted from spec (verify-inventory.test.js:408-430) |
| terra:F7 short light-lane path | author | partially agree | agree; plus neon N1 |
| terra:F8 check outcome before dispatch | author | agree | agree |
| terra:F9 keep CI, no queue | author | agree | agree |
| neon:F1 collapse regen chain (auto-merge, then bypass App) | partially agree | author | stage 1 adopted, stage 2 deferred |
| neon:F2 auto-merge light PRs at creation | partially agree | author | adopted with exclusions |
| neon:F3 T3 bootstrap script | partially agree | author | adopted as `hydrate` |
| neon:F4 eliminate MUST_COMMIT + version single source | partially agree | author | version part adopted; elimination deferred |
| neon:F5 auto-tag guard defects | partially agree | author | verified ci.yml:521-528 (`always()`, no regen.result, dispatch bypass) |
| neon:F6 skill to ~80 lines + TROUBLESHOOTING | partially agree | author | adopted; line count is a target, not a gate |
| neon:F7 fetch PRs inside scripts | partially agree | author | verified: pr-overlap already calls gh when --prs omitted (pr-overlap.mjs:77-85) |
| neon:F8 dispatch gate + stall watchdog | partially agree | author | dispatch gate adopted; watchdog deferred |
| neon:F9 dead CI code | partially agree | author | verified: `--fast` unreachable, `dev` absent on origin, console-views.mjs missing from ui-smoke filter |
| terra:N1 bind publication to verified SHA | author (phase 2) | — | merged into D1 |
| neon:N1 pre-edit pr-overlap is a no-op | — | author (phase 2) | verified: diff is `origin/main...HEAD`, ignores uncommitted work (pr-overlap.mjs:65-70) |
| neon:N2 drop prose behind:0 rule | — | author (phase 2) | verified SKILL.md:365-366 vs strict=false |

# NN Decisions

## NN Decisions: D1 Close the release-guard holes before automating merges
covers:: terra:F1, terra:N1, neon:F5
decision:: In `auto-tag` require `!cancelled()`, `needs.regen.result == 'success'` with `pending == 'false'` on push, and the four gates on `workflow_dispatch` too; tag and publish `github.sha` or skip when `origin/main` has moved past it.
consensus:: agree
priority:: P1

Both analysts found it independently and the consolidator verified it. It is a correctness fix and the
precondition for D2/D3, which make landings more frequent and more concurrent. Heavy lane (release-tag
shape and CI release logic): add a delta spec and an injected-failure test.

## NN Decisions: D2 Auto-merge the chore/regen write-back
covers:: terra:F2, neon:F1
decision:: `regen-writeback.js` arms `gh pr merge --auto --merge` on `chore/regen` only after the idempotence check (ci.yml:499) passes and when `planError` is null; no ruleset bypass.
consensus:: agree
priority:: P1

Removes the human wait on ~1 in 4 PRs while keeping required checks and the pending-before-tag
barrier. The extra CI cycles remain; that is accepted until measured otherwise.

## NN Decisions: D3 Standing authorization for light-lane merges
covers:: terra:F3, neon:F2, neon:N2
decision:: Replace "ask per PR" with a standing rule: a finished light PR opens Ready and arms `--auto --merge`; heavy lane, UI-screenshot approval, chained PRs and PRs whose local typecheck could not run stay manual. Delete the `behind:0` readiness rule.
consensus:: partially agree
priority:: P1

Minority objection (terra): arm at Ready, not at creation, and keep an owner for failed checks.
Resolved by making "finished light PR" open Ready directly; WIP stays Draft. The `behind:0` rule
contradicts `strict=false` and `pr-ready`'s own `disjoint-from-main` design; combined-change risk is
accepted and covered by fix-forward plus D1.

## NN Decisions: D4 Hydrate T3 worktrees at creation
covers:: terra:F4, neon:F3
decision:: Add a single-checkout `nn-session.mjs hydrate` that reuses `hydrateDependencies`/`relinkCore` for the current worktree only, and register it as the cogNNitive T3 project worktree setup script; build nn-core/nn-mcp `dist/` on demand, not on every thread.
consensus:: agree
priority:: P1

Corrects the original candidate 4: `relink` is repo-wide, unlocked and skips a checkout with no
`node_modules`, so it would do nothing in a fresh T3 worktree. Validate with two concurrent new
worktrees. The exact T3 setup-hook mechanism is unverified by the panel (open question).

## NN Decisions: D5 Light-lane skill and a ritual that can detect something
covers:: terra:F7, neon:F6, neon:F7, neon:N1
decision:: Lead the skill with a ~80-100 line light-lane path; move incident history and recovery playbooks to an on-demand `TROUBLESHOOTING.md`; move the nn-mcp lock section to nn-mcp docs; run `nn-session status` before editing and `pr-overlap` once after committing (without `--prs`); retire the `temp/prs.json` + `cmd /c` ritual; fix the stale one-class regen claim.
consensus:: partially agree
priority:: P2

Minority objection (terra): some incident rules prevent failures before they occur (one writer per
worktree, merge safety); keep those preconditions in the main path. Line count is a target, not a gate.

## NN Decisions: D6 Generate blueprint.json from spec_NN.md
covers:: terra:F6, neon:F4
decision:: A regen generator writes `blueprint.json` (name, version, format_version) from the folder and `spec_NN.md` frontmatter; authors edit only the spec.
consensus:: partially agree
priority:: P2

Terra wanted an interim two-field update command first; neon showed and the consolidator verified that
every field is already asserted equal to spec-derived values, so direct generation is small. Classify it
so PR CI materializes it before `verify-inventory.test.js`.

## NN Decisions: D7 One command for stale must-commit artifacts
covers:: terra:F5, neon:F4
decision:: Add `node scripts/regen.js --must-commit` that regenerates only stale must-commit paths and prints them; point the `stale-must-commit` error message at it.
consensus:: partially agree
priority:: P2

Neon's stronger proposal (eliminate MUST_COMMIT) is deferred, see below.

## NN Decisions: D8 Check the brief against main before dispatch
covers:: terra:F8, neon:F8
decision:: Before dispatching, fetch and check the requested outcome against current main code and recent merges; a session that finds its work already landed reports and closes without a tracker-only PR.
consensus:: agree
priority:: P3

## NN Decisions: D9 CI dead code and drift
covers:: neon:F9
decision:: Remove the unreachable `session/**` `--fast` expression and the `dev` push trigger; add `scripts/console-views.mjs` to the ui-smoke filter; fix the stale `GITHUB_TOKEN` comment in regen-writeback.js. Keep `merge_group`.
consensus:: partially agree
priority:: P3

Terra's objection accepted: `merge_group` stays (cheap, and removing it makes a future queue a two-step
change). `dev` verified absent on origin.

# Deferred and rejected

- Deferred: ruleset bypass App and direct regen push to main (neon:F1 stage 2). Trigger: after D2, the
  write-back chain still costs more than ~10 min per release on median.
- Deferred: release on demand / nightly instead of per merge (neon:F1). Trigger: maintainer policy decision.
- Deferred: eliminate or shrink MUST_COMMIT (neon:F4). Trigger: an audit of `scripts/lib/artifact-lanes.js`
  showing which artifacts CI can materialize for every consumer; only neon proposed it.
- Deferred: stalled-thread watchdog (neon:F8). Trigger: a no-write timeout that also checks activity; belongs in
  the orchestrator skill, not here. Only neon proposed it; terra objected that no-write is not proof of a stall.
- Kept as is: five required checks, `strict=false`, no merge queue (terra:F9, both agree).

# Suggested order

First batch: D1 -> D2 -> D3 -> D4 -> D5. D1 must land before D2 and D3. D4 and D5 are independent.
Next queue: D6, D7, D8, D9.

# Open questions and gaps

- How the T3 project worktree setup script is configured (hook name, environment) was not verified.
- Timing figures come from the diagnosis; analysts did not re-measure them.
- No delegate failed; no retry; integrity checks clean after both phases (no change outside the review folder).
