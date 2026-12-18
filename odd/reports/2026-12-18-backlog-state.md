# Backlog state and batch plan (2026-12-18)

- **Reviewed commit:** `origin/main` at `c3086efa2` (fetched 2026-12-18).
- **Scope:** full inventory of open issues in `cogNNitive`, `cogNNitive-web`, `cogNNitive_blueprints` and `_bluepriNNts`; every folder under `openspec/changes/`; every zone of `openspec/backlog_NN.md` (structure and statuses, not a full re-score of old ideas).
- **Inputs:** `odd/reports/2026-12-18-agentview-pending.md` (A1, B1–B5), `odd/reports/2026-12-18-refactor-opportunities.md` (RF-01–RF-21), and the orchestrator's T3 triage.
- **Read-only on code.** Only GitHub issues were created and this report written. A plan does not authorize implementation: the maintainer picks the batches.
- **Not checked:** the backlog's 26 Inbox ideas were counted, not triaged; the three `cogNNitive-web` issues were read by title only; the AgentView report's own coverage limits apply (about 50 of 320 sessions read turn by turn).

## 1. Backlog snapshot

### 1a. Open issues before this pass (cogNNitive)

| # | Title | Verdict | Evidence / next action |
|---|---|---|---|
| 1689 | Console export folds runs without `currentRevs` | current | `scripts/export-console.mjs:1769` calls `helper.foldRun(...)`; filed by the PR #1688 thread. Owned there, not re-filed. |
| 1680 | Console: derive created/last-changed dates from the change ledger | unverifiable | Not re-checked in this pass. `priority:low`, `status:backlog`; stays in the console lane. |
| 1669 | console links: move emitters from `#navigator&focus=` | current | `iNNfo/packages/nn-mcp/src/tools/procedure-banner.ts:67` still emits `#navigator&focus=`. Pair it with #1695 (same file). |
| 1667 | perf(console): hierarchy-axis inference is O(n^2) | unverifiable here | Verified by the AgentView appendix, not re-reproduced. Console lane. |
| 1663 | allow a Field Definition / Concept to declare a default hierarchy axis | deferred on purpose | Spec change held back deliberately (#1661 merged). No action. |
| 1639 | nn-navigation deep-link contract: `navigator-run-step` is broken and its test is a stub | current | `skills/nn-navigation/SKILL.md:92,106,119` still documents `&step=`; the read path is unfixed per the AgentView appendix. Fix with #1638. |
| 1638 | Console deep link `&step=<slug>` is ignored | current | Same evidence. Defect, so it goes before the console refactors. |
| 1635 | export-channel blueprint: declare `max_messages_per_run` and `trigger_hour` | unverifiable | `git grep max_messages_per_run` finds nothing in `iNNfo/`; the owner is the iNNtake domaiNN. The maintainer stopped the iNNtake Gmail export channel on 2026-12-16. See section 4. |
| 1319 | Follow-ups: unowned deferrals from #1315 and #1316 | unverifiable | Not re-checked; `status:needs-decision` is already set. |
| 1302 | coNNtent animation unification | deferred | Explicitly "until a real episode needs it". No action. |

### 1b. Other trackers

| Repo | Open | Note |
|---|---|---|
| `cogNNitive-web` | #45, #46, #47 | All three are coNNtent items moved from `cogNNitive`. Owner is the coNNtent bluepriNNt. Classified web-only/owner-external, not triaged further. #47 is a high-risk migration with an undecided owner repo. |
| `cogNNitive_blueprints` | #26, #9 | Package-side renames and dependency declaration. Not checked. |
| `_bluepriNNts` | #43, #28, #24 (+ #50 filed here) | #43 rehydrate copies, #28 upgrade-the-tool notice, #24 coNNtent series. Already tracked by the owning domaiNNs. |

### 1c. OpenSpec changes

`openspec/changes/` holds 21 folders besides `archive/`. All 21 map to merged PRs per the refactor report (RF-03); I re-checked three of them against `git log` (`accept-provenance-warnings`, `concept-extension`, `typed-procedure-call`), and each has landed. No heavy-lane change is genuinely open on `main`. One more delta, `procedure-run-caller`, exists only on the PR #1688 branch.

### 1d. Backlog document (`openspec/backlog_NN.md`)

| Zone | State |
|---|---|
| Inbox | 26 `Idea` lines, untriaged. |
| Open Items | `docs-*` (6, batch b10, planned); `okf-export-projector` (b4e, heavy, planned); `blueprints-per-unit-pins` and `channel-drift-gate-shape` (b6, heavy, high risk, planned); `a2ui-d2-edit-projection` and `step-request-interactive-input` (b8, planned); `blueprint-catalog-endpoint-consistency` (deferred, no trigger). |
| Batches | b1–b3, b6a, b7, b9 done. Planned: b4e, b6, b8, b10, b11. |
| Defect found | Batch **b11** (`openspec-change-folder-retention`) names an item that does not exist anywhere in the document (`grep` finds only the batch line). #1700 absorbs b11 and its acceptance criteria say to retire it. |

### 1e. Pending from the orchestrator's T3 triage

| Item | Treatment |
|---|---|
| PR #1688 (draft, `t3/procedure-run-caller`, runs V_0-11-0) | In flight elsewhere. Its thread owns P5 (dropped) and #1689 (`currentRevs`). **Not duplicated.** It is the main sequencing gate below: it edits `procedure-state.ts`, `run.ts`, `canonical-registry.ts`, `runs/spec_NN.md`, `render-procedure-stepper.js`, `export-console.mjs`, the console bundle and the testlab console. |
| Innovation domaiNN: OPP-002, rehydration, procedure steps 6–7 | Blocked on the maintainer. Listed in section 4, not as work. |
| Branch `session/orchestrator-1-ledger` | See section 1f. |

### 1f. Recommendation on `session/orchestrator-1-ledger`

**Drop it.** The branch has 14 commits ahead of `main` and changes exactly one file, `odd/orchestration/2026-12-16-sessions.md` (+127 lines). `main` already holds that file at 322 lines (against 163 on the branch). Only 4 branch lines are absent from `main`: one stale "Completed, unsettled" status line and a three-line 17:10Z hand-off note that the later ledger supersedes. Nothing on the branch is needed. The orchestrator thread should delete the remote branch (`git push origin --delete session/orchestrator-1-ledger`) after this PR lands. I did not delete it.

## 2. Issues filed or linked

Filed in `cogNNitive/cogNNitive` unless noted. Acceptance criteria are in each issue.

| Issue | Source | Title | Lane | Value / effort |
|---|---|---|---|---|
| [#1695](https://github.com/cogNNitive/cogNNitive/issues/1695) | A1 | procedure hand-off: add an HTTP serve-console link next to the `file://` URL | light | M / S |
| [#1696](https://github.com/cogNNitive/cogNNitive/issues/1696) | B1 + RF-07 | legacy-migration messages print a repo-relative `migrate-domain.js` path; executions detector duplicated | light | M / S |
| [#1697](https://github.com/cogNNitive/cogNNitive/issues/1697) | B3 | review the 17 distributed procedures; prove hydrate→run for all core bluepriNNts | light, read-mostly | M / M |
| [_bluepriNNts#50](https://github.com/cogNNitive/_bluepriNNts/issues/50) | B5 | coNNtent: retired console-view tests remain; `blueprint.json` not regenerated | owner repo | L / S |
| [#1698](https://github.com/cogNNitive/cogNNitive/issues/1698) | RF-01 | publish the `nature:` grammar in `iNNfo_V_0-12-0`, repin core bluepriNNts | **heavy** | H / M |
| [#1699](https://github.com/cogNNitive/cogNNitive/issues/1699) | RF-02 | `template-package-spec.md` still describes samples and remote resolution | light | M / S |
| [#1700](https://github.com/cogNNitive/cogNNitive/issues/1700) | RF-03 (+ b11) | archive the 21 shipped delta specs | light | M / S |
| [#1701](https://github.com/cogNNitive/cogNNitive/issues/1701) | RF-04 | console resolves schemas domain-only like the engine | light | H / M |
| [#1702](https://github.com/cogNNitive/cogNNitive/issues/1702) | RF-05 + RF-15 + B4 | delete retired explorer/structure/rail residue and legacy hash aliases | light, hot files | M / M |
| [#1703](https://github.com/cogNNitive/cogNNitive/issues/1703) | RF-06 | remove the run `events` bridge | light, hot files | M / M |
| [#1704](https://github.com/cogNNitive/cogNNitive/issues/1704) | RF-08 | testlab: re-hydrate `procedures`/`runs` and add a digest-parity test | light, large MUST_COMMIT diff | H / S |
| [#1705](https://github.com/cogNNitive/cogNNitive/issues/1705) | RF-09 | preview manifest frozen since 2026-12-10, no gate regenerates it | light | H / S |
| [#1706](https://github.com/cogNNitive/cogNNitive/issues/1706) | RF-12 (+ RF-21 part) | delete dead remote hydration, auth and freshness code | light, security-adjacent | H / M |
| [#1707](https://github.com/cogNNitive/cogNNitive/issues/1707) | RF-16 | canonical registry aliases map retired pins to current content | light | M / M |
| [#1708](https://github.com/cogNNitive/cogNNitive/issues/1708) | RF-17 (+ RF-21 part) | remove the resolver tier for bluepriNNts bundled in installed skills | light | M / S |
| [#1709](https://github.com/cogNNitive/cogNNitive/issues/1709) | RF-18 | delete the one-shot procedure rewrites in `migrate-domain.js` (after an audit) | light | M / M |
| [#1710](https://github.com/cogNNitive/cogNNitive/issues/1710) | RF-10, RF-11, RF-13, RF-14, RF-19 | five expired leftovers, one commit each | light | L / S |

**Linked, not filed:** #1689 (currentRevs) and PR #1688 (in flight elsewhere); #1638, #1639, #1667, #1669, #1663, #1680 (already track their items from the AgentView appendix); #1319 and #1302 (deferred).

**Not filed on purpose:**

- B4 (stale "Dim untaken" comment) is folded into #1702 as one line.
- B2 and RF-20 need a maintainer decision (section 4).
- RF-21 is split between #1706 (the `resolver-node.ts` comment) and #1708 (the other two comments).
- The YAGNI-rejected ideas (`latestAppliedAt` shortcut, no-console-regen-per-apply, graded console history) appear nowhere.
- The refactor report's "Keep, and why" table (section 6) generates no work.

## 3. Proposed batch plan

Order is by value over effort, with the dependency and file-collision constraints below. Hot files (`nn-runtime.js`, `nn-ui.css`, `export-console.mjs`, `canonical-registry.ts`, `server.ts`, `apply-change.ts`, console bundle, testlab console) are one PR at a time. MUST_COMMIT regenerations that collide are mechanical: merge `origin/main` and rerun `regen --must-commit`, never hand-resolve.

**The gate:** PR #1688 owns `procedure-state.ts`, `run.ts`, `canonical-registry.ts`, `runs/spec_NN.md`, `render-procedure-stepper.js`, `export-console.mjs`, the console bundle and the testlab console. Every batch marked "after #1688" waits for its merge.

| Batch | Issues | Start | Risk | Depends on | Owns (do not touch elsewhere) |
|---|---|---|---|---|---|
| **A. Published-artifact hygiene** | #1705, #1700, #1699 (three sessions) | now | L | none | #1705: `scripts/regen.js`, `scripts/lib/{freshness-guards,artifact-lanes}.js`, `docs/use/manifest-next.md`. #1700: `openspec/changes/**`, `openspec/backlog_NN.md` (the only writer this wave). #1699: `docs/innfo/template-package-spec.md`. |
| **B. Hand-off and reviews** | #1695 then #1669 (one session), #1697 (one session) | now | L | none | #1695/#1669: `iNNfo/packages/nn-mcp/src/tools/procedure-{handoff,banner}.ts`, `skills/nn-navigation/SKILL.md`. Not `procedure-state.ts` (#1688). #1697: findings only under `odd/reports/`; no source edits. |
| **C. nn-core dead code** | #1706, #1708 (two sessions, parallel) | now | M (security guards in #1706) | none | #1706: `changeset/engine/{resolver-node,validate,spec}.ts`, `validator/knowledge.ts`, nn-mcp `resolver-node.spec.ts`. #1708: `src/resolver.ts`, `naming/contract.ts`. |
| **D. Tooling leftovers** | #1710 | after A merges #1705 | L | #1705 (both touch `scripts/manifest/`) | `manifest/source.yaml`, `scripts/serve-console*`, `scripts/lib/{cli-args,cli-usage,blueprint-publish}.js`, `scripts/release/plan-auto-tags*`, `odd/tasks`, `odd/designs`, `.agents/skills/nn-dev-orchestrator`. |
| **E. Diagnostics text** | #1696 | after #1688 | L | #1688 | `procedure-state.ts`, `check-workspace.ts`, nn-core `procedure/run.ts`, `sync/declarations.ts`, `console/payload-builder.ts`, `skills/nn-preflight/scripts/domain-audit.js`, `skills/nn-sources/SKILL.md`. |
| **F. Schema resolution chain** | #1701, then #1707 | #1701 after C and a real-domaiNN `check_domain` pass; #1707 after #1701 and #1688 | M | #1701→#1707; #1707 also waits for #1688 | #1701: nn-core `console/schema-resolution.ts`. #1707: `canonical-registry.ts` and its generator. |
| **G. Console lane (strictly serial)** | #1638+#1639, then #1704, then #1702, then #1703, then #1667/#1669/#1680 by priority | after #1688 | M each, one at a time | #1688; #1704 needs the V_0-11-0 `runs` copy, so it must follow #1688 | Whoever holds the lane owns `nn-runtime.js`, `nn-ui.css`, `render-procedure-stepper.js`, `export-console.mjs`, the bundle and the testlab console. Defects (#1638/#1639) precede refactors. |
| **H. Heavy: `nature:` spec** | #1698 | after E, F and G settle and the maintainer approves the new meta-spec version | H (release shape: bumps every core bluepriNNt) | #1688, #1707 | Core `spec_NN.md` files (`changes`, `procedures`, `runs`, `sources`, `artifacts`, `sidecar`), `iNNfo/specs/iNNfo_V_0-12-0_NN.md`, an OpenSpec delta. Runs alone. |
| **I. Migration cleanup** | #1709 | when the `lineage-audit --plan` pass over `_bluepriNNts` is clean | M | audit | `skills/nn-update/**`. |
| **J. Owner repo** | `_bluepriNNts#50` | with the next coNNtent publish | L | none | `coNNtent_NN/**` in `_bluepriNNts`. |

**Pre-existing planned backlog batches** (b4e `okf-export-projector`, b6 `blueprints-per-unit-pins` + `channel-drift-gate-shape`, b8, b10 docs, b11) stay as the backlog document has them, with two changes proposed for the session that retires them: #1700 retires b11, and b6 stays isolated and last because it is a high-risk release-shape change. None of them collides with A–J except b10 (`docs/documentation/**`), which is disjoint from #1699 (`docs/innfo/`).

**Recommended first wave** (file-disjoint, none waits on #1688): #1705, #1700, #1695, #1706 and #1697. Batches A–C hold seven sessions in total, so cap the wave by review capacity and start #1699 and #1708 as slots free up. Everything else waits on #1688 or on an earlier batch.

**Review budget:** #1702, #1703 and #1706 can exceed 400 changed lines, mostly deleted lines. Split each into a mechanical rename commit and a deletion commit (`work-unit-commits`).

## 4. Needs maintainer decision

| # | Decision | Why it blocks | Options |
|---|---|---|---|
| 1 | **B2: does "Start this step" always travel with the answer?** | The maintainer called the extra click "unnecessary bureaucracy" and left the rule open. `render-procedure-stepper.js:4720,:7581` still renders the Start action when `!startFirst && askable.indexOf('start') !== -1`. No issue filed until decided. | (a) start is implicit in the first answer on every human step; (b) keep it only for multi-output steps; (c) keep as is. Then it becomes an M-effort console-lane issue. |
| 2 | **RF-20: delete `docs/innfo/samples/lifecycle-ghostbusters/` (11 files, a public URL)?** | Unlinked, pins the extracted `business` bluepriNNt. Deleting a public page is the maintainer's call, even though it is not a path relocation. | Delete it and the skip rule at `scripts/check-spec-version.mjs:318`, or keep it. |
| 3 | **Innovation domaiNN: OPP-002, rehydration, procedure steps 6–7.** | Waiting on the maintainer in another thread. Not work for this backlog. | Maintainer answers there. |
| 4 | **#1635 (`max_messages_per_run`, `trigger_hour`): still wanted?** | The maintainer stopped the iNNtake Gmail export channel on 2026-12-16 (`_bluepriNNts` PR #46 closed unmerged). If the channel is dead, the fields have no consumer. | Close as obsolete, or keep as deferred. |
| 5 | **#1698: approve a new meta-spec version `iNNfo_V_0-12-0`.** | It publishes a spec URL and bumps six core bluepriNNts. Published specs are write-once, so the alternative is leaving `nature` undocumented. | Approve before Batch H starts, or decide the grammar is documented enough in `blueprints.md`. |
| 6 | **#1705: regenerate or retire the preview manifest.** | Needs only a default, so the implementer decides with evidence. Default: regenerate (option a). Flag only if you prefer deleting the preview channel. | (a) regen guard, (b) delete both copies. |
| 7 | **Delete `session/orchestrator-1-ledger`?** | Recommended yes (section 1f). The orchestrator thread performs it, since it owns the cleanup. | Drop, or keep for audit. |

## 5. Method note

- Duplicate check: `gh issue list --state all --search` for each candidate in `cogNNitive` (24 queries: serve-console, migrate-domain, preview manifest, testlab, resolver, aliases, openspec archive, `odd/tasks`, `templates-dir`, `plan-auto-tags`, "Dim untaken", and others) plus a read of every open issue in the four repos. Nothing matched except #1303 (precedent for archiving shipped deltas, closed) and #1305 (closed; its registry-alias item reopens here as #1707).
- Report claims I re-verified on `origin/main`: `serve-console.mjs` copies are byte-identical; `source.yaml` still pins `V_0-19-1` and `V_0-13-0`; `HISTORICAL_SUBJECT_OVERRIDES` still exists; "Dim untaken" appears only in `nn-ui.css:13507`; `personTurnMessage` emits only the fenced `consoleUrl`; the three `_bluepriNNts` coNNtent paths exist. Others are taken from the reports with their stated evidence and are marked as such in the issues.
- The AgentView appendix items are the only evidence for #1667, #1663, #1638 and #1639 being current. I did not run a console.
