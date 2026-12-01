---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Independent analysis - terra"
---

# NN Findings

## NN Findings: F1 Bind release decisions to the tested commit
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: inferred
code_ref:: .github/workflows/ci.yml:521, .github/workflows/ci.yml:550
recommendation:: For push runs tag only the exact SHA whose gates and regeneration completed; if main has advanced, skip and let its own run release it. Apply equivalent explicit checks to manual dispatch.
tags:: [release, concurrency]

The job tests and takes the pending result from its own run, but fetches and tags current main later. A newer merge can therefore be selected without that run's gate or regen proof; workflow_dispatch also explicitly bypasses those gate-result conditions. This is a race inferred from the workflow, not a reproduced incident. A SHA fence may defer a release under sustained traffic, so ensure the latest run or a deliberate retry can complete. Do this before automating more merges.

## NN Findings: F2 Automate the write-back without weakening its freshness boundary
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: scripts/regen-writeback.js:231, scripts/regen-writeback.js:250, .github/workflows/ci.yml:501
recommendation:: Refine candidate 2: enable auto-merge for the existing regen PR after verifying its current head and base are fresh, and refresh or retry when main advances; retain required checks and the pending-before-tag barrier.
tags:: [regen, release]

The script opens or refreshes a PR but does not request auto-merge, and tagging waits for pending write-back. Automating that handoff removes a human wait but not the extra PR CI or push CI, and a force-pushed branch and advancing main need explicit race handling. A direct-push bypass or moving version generation before tagging is a larger release and permission redesign; defer it unless measurement shows the remaining cycle is worth that risk. The reported frequency and timings are diagnosis inputs, not independently checked.

## NN Findings: F3 Make light-lane merging an explicit standing authorization
category:: change
impact:: high
effort:: low
risk:: medium
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:205, .agents/skills/nn-dev-development/SKILL.md:343, .agents/skills/nn-dev-development/SKILL.md:398
recommendation:: Refine candidate 1: let the maintainer opt into a standing policy for eligible light PRs, then have the owning thread enable auto-merge when ready; preserve per-PR approval for heavy or exceptional changes.
tags:: [coordination, light-lane]

The present skill explicitly asks the maintainer for every merge, even though it classifies light work separately. Auto-merge at PR creation conflicts with the draft/ready flow and the skill's current-head and up-to-date-base checks; define eligibility at ready, not merely at creation, and keep an owner responsible for failed or stale checks. It removes waiting for a user turn, not CI time. The diagnosis's four-minute median and tail are not independently validated; trial the change and measure end-to-end wait rather than promising a broad speedup.

## NN Findings: F4 Prepare T3 worktrees only as much as the task needs
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: inferred
code_ref:: .agents/skills/nn-dev-development/SKILL.md:55, .agents/skills/nn-dev-development/SKILL.md:100, .agents/skills/nn-dev-development/SKILL.md:115
recommendation:: Refine candidate 4: add an idempotent T3 setup that checks dependencies and local build outputs, uses a safe per-worktree install when needed, and builds core/MCP on demand; validate it with two concurrent worktrees.
tags:: [worktrees, setup]

The skill directs T3 to create its own worktree and separately documents missing or incorrectly shared links and unbuilt dist. It says relink repairs every checkout, while warning against npm ci through a junction; blindly running relink plus builds in every parallel thread could affect neighbors or waste time. The actual T3 project settings and implementation of relink were not inspected, so the proposed setup and claimed root cause require a real new-worktree test. Prefer a cheap readiness check and actionable failure over a mandatory full build for a prose-only fix.

## NN Findings: F5 Give agents one precise generated-artifact check
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:284, .agents/skills/nn-dev-development/SKILL.md:290, .github/workflows/ci.yml:94
recommendation:: Refine candidate 3: expose one documented pre-push command that identifies and regenerates only stale must-commit outputs, shows the exact resulting paths, and leaves ordinary derived outputs to the existing lane.
tags:: [generated-artifacts, developer-experience]

The skill distinguishes must-commit artifacts from lane-owned output, while PR CI regenerates derived artifacts in its workspace. Asking every agent to infer the exception from a list invites an avoidable CI round trip. Preserve normalization of nondeterministic timestamps and avoid staging unrelated changes automatically. The precise generator interface and completeness of the artifact list were not inspected; implement the command against the real classification and test it.

## NN Findings: F6 Derive blueprint versions from one chosen authority
category:: change
impact:: medium
effort:: medium
risk:: medium
evidence:: unverified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:501, temp/analysis/dev-process-friction/diagnosis.md:39
recommendation:: Refine candidate 3: first trace every version consumer and release ordering, then designate the spec version as canonical only if those consumers can safely derive their mirrors; provide a single version-update command in the meantime.
tags:: [versions, release]

The diagnosis reports duplicate authored versions and proposes spec-derived mirrors, but those referenced files and the inventory test are outside this review's allowed file set. Therefore neither the duplication nor the safest authoritative source is independently verified. Removing a field or changing when it is produced may break published consumers or tag/version consistency; do not infer that a single-source migration is a small mechanical edit. A command that updates both fields is a lower-risk interim alternative but does not eliminate duplication.

## NN Findings: F7 Replace repeated checks with a short light-lane path
category:: refactor
impact:: medium
effort:: low
risk:: medium
evidence:: verified
code_ref:: .agents/skills/nn-dev-development/SKILL.md:154, .agents/skills/nn-dev-development/SKILL.md:191, .agents/skills/nn-dev-development/SKILL.md:215
recommendation:: Agree with candidate 5: lead with a compact light-lane checklist and move incident history to an on-demand appendix; take one overlap snapshot before editing and recheck only when the base or candidate changes before landing.
tags:: [process, simplification]

The process asks for the same three-command scan before first write, push, and merge, despite calling ordinary work light. A snapshot is not a lock: other agents can start afterwards, so retain a cheap final freshness/conflict check and single-owner worktrees, rather than pretending one startup check prevents races. An 80-line limit is a writing target, not a new gate; do not replace the current instructions with a new framework or tracker.

## NN Findings: F8 Check the outcome, not just recent commit subjects
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: inferred
code_ref:: .agents/skills/nn-dev-development/SKILL.md:171, temp/analysis/dev-process-friction/diagnosis.md:60
recommendation:: Refine candidate 6: before dispatch, refresh main and briefly compare the requested outcome with the relevant current code and recent merged changes; skip the thread if already satisfied.
tags:: [dispatch, coordination]

The skill notes that open-PR overlap cannot see work already merged, and the diagnosis reports stale briefs. Commit subjects alone cannot prove that a behavior is implemented or still correct, so a log check is a useful hint rather than a completion test. Keep this a bounded dispatcher check, not another required artifact, and do not cancel an active owner based solely on a title.

## NN Findings: F9 Keep CI and avoid adding a queue by default
category:: improvement
impact:: medium
effort:: low
risk:: medium
evidence:: inferred
code_ref:: .agents/skills/nn-dev-development/SKILL.md:329, .agents/skills/nn-dev-development/SKILL.md:375, .github/workflows/ci.yml:54
recommendation:: Keep the existing required jobs and permissive merge model initially; track red-main incidents and time-to-recovery, and introduce serialized integration only if the observed cost exceeds the added waiting.
tags:: [ci, tradeoffs]

The skill explicitly accepts the possibility of combined failures rather than a serialized queue, and documents non-strict required checks. The diagnosis attributes more delay to coordination than CI, but those API measurements were not independently checked. This is a deliberate reliability-versus-throughput tradeoff, not proof that individually green PRs compose safely; a queue or strict up-to-date rule is the alternative if red main or repair cost becomes unacceptable. Remove unnecessary handoffs before cutting safety checks or building additional orchestration.
