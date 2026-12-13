# Backlog review - 2026-12-13

## Proposed implementation order (not yet selected for implementation)

Effort S/M/L and value/risk L/M/H are estimates, not measured durations. Work in a
row is a candidate batch, subject to owner verification and the user's selection.
Investigations and conditional ideas are not implementation-ready merely because they
appear in this table. Published package changes start in their authoring domaiNN.

| Order | Work | Owner | Value / effort / risk | Readiness and done when |
|---|---|---|---|---|
| 1 | #1494: restore reliable nn-mcp test feedback | cogNNitive | H / M / M | Partially reproduced; isolate each failure, then make the documented clean suite pass or name an explicit prerequisite. |
| 2 | iNNtake #17: provenance, missing payloads and backup | `_bluepriNNts` / iNNtake | H / M / M | Preserve issue checklist; check existing evidence and backups without inventing missing bytes. |
| 3 | web#54 missing-target feedback and #1477 usage collision | cogNNitive | M / M / M | Related console surface, distinct symptoms; reproduce #1477 and retain the working domain catalog. Split if the diff grows. |
| 4 | web#45 gate instructions | coNNtent authoring domaiNN | M / S / L | Message exists in published source; verify current save/import flow and give actionable instructions for each affected gate. |
| 5 | business package dependencies, blueprints#9 | business authoring domaiNN | M / S / M | Manifest lacks dependencies at dc6ecb40; establish actual required packages and publish a new package version. |
| 6 | coNNtent scene/gate display, web#46 | coNNtent authoring domaiNN | M / M / M | Scene mapping indicates a gap; reproduce missing required scene and reopening count in the current console before changing it. |
| 7 | Documentation reader jobs, b10 | cogNNitive | M / L / L | Existing model and generator share a surface. Split the six items into reviewable units; preserve section/description dependency. |
| 8 | Compact element reslug, #1515 | cogNNitive | H / L / H | Isolated public contract and identity migration; design reference and history behavior, then repair an existing compact element without losing provenance. |
| 9 | Core per-unit pins and enforcing gate, b6 | cogNNitive | H / M / H | Isolated release-shape change with its gate. Confirm core scope and pin semantics first. |
| 10 | OKF projector, b4e | cogNNitive | M / L / H | The command and target contract need a fresh scoped assessment; isolate from release work. |
| 11 | Edit descriptor and interactive request, b8 | cogNNitive | M / M / M | Recheck each contract independently and split if unrelated; the interactive end-to-end gap is unverified. |
| 12 | OpenSpec hygiene, b11 | cogNNitive | L / M / L | Compare every requirement with live code before archiving; retained open where coverage is incomplete. |
| Deferred | #1298 machine checklist; #1319 decisions; #1321 conditional catalog drift; #1302 animation; blueprints#26; web#47 | respective owners | L–H / unknown / L–H | Keep existing triggers or unresolved design decisions; no batch until the trigger, scope or owner is established. |

The remaining inbox ideas need refinement before estimates or execution. In particular,
deep links overlap web#54 only for missing-target behavior; preflight, overlap and regen
are separate investigations. Merkle invalidation, remote origins, maturity, discovery,
URI scheme and metering lack a demonstrated scope. The two sources duplicate-guard
ideas and procedure output-status guidance need owner-specific confirmation. Conversation
close naming needs a platform-specific collision reproduction. No closure follows solely
from an idea's age or from an existing related feature.

Backlog inventory, 2026-12-13, source e3b4532feddec41f739edfc353a1a2b25d4944b1.
GitHub issues are the primary records for engineering work. The entries below are an
inventory and do not claim that behavior was reproduced unless explicitly stated.

Engineering issues:
- #1515: current gap, high-risk public changeset contract; types.ts:9-24 lists no
  compact-element reslug operation, while history.ts:83 folds move_model only.
- #1494: current, priority unassigned; at e3b4532fe the two named suites failed 5/5
  from the repository root using vitest --no-file-parallelism: security-policy.test.ts:5
  resolves from process.cwd() and cache-isolation.test.ts:13 assumes an environment
  variable. The other reported suites were not reproduced in this audit.
- #1477: plausible console scope collision, not reproduced in this audit;
  schema-resolution.ts:168-180 synthesizes usage and render-procedure-stepper.js:999
  labels usage Getting started. Reproduce the scope precedence before choosing a fix.
- #1298: local machine checklist, low priority; the lanes worktree is no longer listed.
  The remaining profile and scratch-domain cleanup has not been verified.
- #1319: low priority, needs decisions on breaking vocabulary and migration semantics;
  lineage-audit.js:328-333 retains the alias and odd/tasks/blueprint-tooling-fixes.md:28
  records T8 done. The issue's unfinished follow-ups remain separate from that closure.
- #1321: partially addressed by #1335 and tracked by blueprint-catalog-endpoint-consistency
  below. Current endpoint equality and actual profile state were not rechecked here.
- #1302: same work as the coNNtent animation idea below; retain #1302 as the primary
  record for now, defer until a real episode needs it, and route authoring to the
  coNNtent domaiNN and distribution to cogNNitive_blueprints.

Public intake cogNNitive-web: #54 includes domain procedures and missing-target feedback;
scripts/export-console.test.mjs:1943-2028 covers listing domain procedures, and
nn-runtime.js:14513-14520 returns silently when the `#el-` element is absent. The
first claim has coverage; the missing-target feedback remains a current gap. #45 and #46
belong to coNNtent; the extracted package has pipeline.mjs:658 and :820 matching #45,
and console-view-conntent.data.mjs:414 maps only parsed scenes as in #46. These are
indications from the local distribution checkout, not a current release verification.
For #47, coNNtent/skills/nn-conntent/scripts/lib/video-guard.mjs owns ledger code;
the write-policy migration and spend-guard design remain unverified. Keep all four open.

Ecosystem inventory added 2026-12-13: cogNNitive_blueprints has open #26 (coNNtent
domain defaults) and #9 (business dependencies). `_bluepriNNts` has #23 (iNNtake
run requests and slots), #17 (iNNtake provenance, missing payloads and backup), #24
(coNNtent series). #25 (LC_programas rehydration) is now closed. Recheck
current state and canonical ownership before closing or transferring any of them.
In the locally known `cogNNitive_blueprints` origin/main, business/blueprint.json is
V_0-5-3 and has no dependencies field (#9); coNNtent's video-scope.mjs still names
video-defaults (#26). Check the remote ref freshness before treating either as final.
In `_bluepriNNts` main, iNNtake's ingest procedure still has `{origin}` and `{bundle-id}`
paths, and triage has `{changeset-id}`; whether each slot is declared and runnable
requires checking #23 end to end. The primary checkout has no iNNtake or coNNtent dirty
files now, but #17 also describes historical applied changesets and must not be closed
from a clean status alone. #17's follow-up comment lists provenance, missing payloads,
backup and web#54; its domain label was corrected to domain:iNNtake.

Domain inventory from `_bluepriNNts` HEAD ab58297: LC_programas, analysis,
business-model, business, coNNtent, design-presets, documentation, domotica, iNNtake,
innovation, metrics, organization, projects, repository, site, source-package,
stakeholders and visual-catalog. The open tracker issues name iNNtake and coNNtent;
the other domains have no open issue in that tracker as of this inventory. This is
not proof that their data or local ideas are free of defects. The coNNtent handoff
names web#35–44, all currently closed; their individual fixes were not revalidated.

The local version-parity --no-fetch check agrees for core MCP, console, skills and
bluepriNNts except LC_programas in the main checkout; its separate active worktree is
being handled in the coordinating session. Independent packages are outside this check.

Inbox classification (ideas remain open unless explicitly moved):
- Console deep links: partially delivered; nn-runtime.js:5096-5163 implements navigator
  links and #1474 ships nn-navigation. Procedure/run/filter coverage and error handling
  remain unverified; compare this idea with web#54 before splitting work.
- Preflight: needs operation-specific review; nn-preflight/SKILL.md:68 and :85 describe
  both blocking checks and informational upgrades. Do not remove safety gates by default.
- PR overlap and regeneration: tooling investigations; pr-overlap.mjs checks shared paths,
  while regen.js owns generated outputs. Measure actual contention and churn first.
- Merkle invalidation, remote submodels, workspace maturity, discovery channels and innfo
  URI scheme: proposals with insufficient evidence of demand or a complete contract.
  The URI proposal overlaps the console deep-link idea but has a different scope.
- Reuse import guard and near-duplicate binaries: sources investigations; scanner.js:40
  invokes duplicate guarding; persistence and converted-body matching need verification.
- Procedure output_status guidance: authoring guidance candidate; procedures/spec_NN.md:165
  declares the field. Check the owning blueprint and example before proposing wording.
- Delegate metering: tooling proposal; runtime usage availability and ledger location need
  a decision before estimating costs.
- coNNtent animation: duplicate of #1302, deferred as stated above.
- Conversation close naming: current risk candidate; conversations.js:279-297 discards
  the time and renames to date plus title. Collision behavior is platform-dependent and
  must be reproduced before treating overwrite as a confirmed cross-platform defect.

Open change folders (inventory only; a merged commit does not establish that every
requirement is satisfied, so none is archived in this review):
- accept-provenance-warnings: unverified; compare the four requirements with the
  current acknowledgement and summary implementation.
- blueprint-publish and package-generate-publish: unverified; b11 owns requirement-by-
  requirement review against scripts/lib/skills-commands.js before archival.
- concept-extension: partially implemented by #1397; b11 owns the remaining requirement
  check before archival.
- console-run-requests: partially implemented by 116863374; check both direct-save and
  import requirements before archival.
- domain-alert-acknowledgements: partially implemented by 2d46efa24; verify the complete
  diagnostic acknowledgement contract before archival.
- procedure-templates: design at c5933132d; implementation and ownership unverified.
- procedures-cmmn-alignment: partially implemented by 36b06580e; verify each requirement.
- typed-procedure-call: partially implemented by bba7d1827 and efb1f0896; verify console
  and migration requirements before archival.

The deferred ideas retain their existing reopening conditions in the backlog. They are
decisions, not additional scheduled work; this review did not revalidate their triggers.

Open items: the six documentation items remain improvement proposals; section names and
the experimental warning still appear in documentation_NN.md:30-54 and apps.md:1-5.
The OKF projector needs a fresh scoped check. Per-unit pins remain a release concern:
blueprint-versions.js:249-257 stamps every catalog entry with the batch tag, and
channel-drift.js:28 recognizes tag shapes. coNNtent no longer belongs to the core release;
the per-unit pin acceptance example was corrected to refer to core bluepriNNts.
a2ui-d2-edit-projection remains a candidate:
review.js:919 keeps kuModalTarget inside the controller. The Step Request proposal is
partially verified: executions/spec_NN.md defines only start, wait, complete and fail;
the interactive end-to-end gap is unverified. b11 folders exist but each requirement
needs verification before archival. Historical shipped and retired entries were not
re-audited. No issue was closed on this inventory alone.
