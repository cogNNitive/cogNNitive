# Backlog review - 2026-12-13

## Proposed batches by purpose (not yet selected for implementation)

Effort S/M/L and value/risk L/M/H are estimates, not measured durations. Work in a
row is a candidate batch, subject to owner verification and the user's selection.
Investigations and conditional ideas are not implementation-ready merely because they
appear in this table. Published package changes start in their authoring domaiNN.

| Batch | Purpose | Work and owner | Value / effort / risk | Decision and completion |
|---|---|---|---|---|
| F1 | Confirmed test failures | #1494, cogNNitive | H / M / M | Fix the five reproduced failures; investigate the other suites individually. Done when the documented suite passes or names a checked prerequisite. |
| F2 | Confirmed missing feedback | web#54, cogNNitive | M / S–M / M | The router silently ignores a missing element. Show useful feedback and retain working links; confirm behavior in the supported export. |
| F3 | Potential user-facing defect | web#45, coNNtent authoring domaiNN | M / S / L | The current message omits the save/import step. Verify the current workflow and correct both affected gate instructions. |
| F4 | Domain integrity and recovery | iNNtake #17, `_bluepriNNts` | H / M / M | Review provenance, recoverable payloads and backup separately; do not fabricate missing data. |
| I1 | Verify suspected defects | #1477 and web#46, respective owners | M / S–M / L | Reproduce each symptom before approving a fix; split implementation by owner and finding. |
| I2 | Verify package dependency gap | blueprints#9, business authoring domaiNN | M / S / M | Confirm required dependencies and installation impact, then propose the package change if needed. |

### Execution status (2026-12-13)

- **F1** Done. The failures came from the test run location, not product defects (cogNNitive#1520). The full nn-mcp suite passes (118 files, 1189 tests); #1494 closed.
- **F2** Done. The console reports a missing linked element (cogNNitive#1521). web#54 closed after re-exporting iNNtake: its seven own procedures now reach the console.
- **F3** Done in the source domaiNN. Both coNNtent gate messages explain saving, importing and re-running (`_bluepriNNts`#26). It reaches cogNNitive_blueprints with the next coNNtent release.
- **F4** Partly done. `_bluepriNNts`#23 closed (superseded by cogNNitive#1440 and #1476; slots validate). #17 stays open for two decisions: 279 provenance diagnostics that cannot be filled without the original sources, and run payloads with no verified source.
- **I1** Investigated, not implemented. The `usage` id collision is cogNNitive#1477 (the id is reserved by file name; it needs a design decision: reserve by declaration, or namespace per blueprint). The coNNtent scene banner (web#46) is unchanged in code and not reproduced; deferred.
- **I2** Source change merged (`_bluepriNNts`#27): `business` V_0-5-4 declares its five sub-blueprints as dependencies. Publishing waits for the author's showcase check (`publish-blueprint-package`); blueprints#9 stays open until then.

| V1 | High-value, small improvement | No independently verified candidate yet | — | Do not label an unverified idea as high value or small merely to fill a batch. |
| V2 | Documentation usability | b10, cogNNitive | M / L / L | Optional reader improvements; split into small reviewable units, preserving the model-description dependency. |
| R1 | High-risk identity repair | #1515, cogNNitive | H / L / H | Isolated contract and identity migration. Design references and history before implementing compact reslug. |
| R2 | High-risk release integrity | b6, cogNNitive | H / M / H | Isolate the per-unit pin change with the gate that protects it; confirm core release semantics first. |
| O1 | Optional interoperability | b4e OKF projector, cogNNitive | M / L / H | Confirm the current contract and a consumer before scheduling; keep isolated if pursued. |
| O2 | Optional authoring capabilities | b8 edit descriptor and interactive request, cogNNitive | M / M / M | Refine independently; demand and the interactive end-to-end gap remain unverified. |
| O3 | Maintenance hygiene | b11 OpenSpec folders, cogNNitive | L / M / L | Verify requirements before archiving; no product behavior is scheduled here. |
| D | Deferred / decision required | #1298, #1319, #1321, #1302, blueprints#26, web#47 | varies | Keep existing conditions and owners; refine separately when a trigger or decision makes the work actionable. |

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
