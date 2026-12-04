---
level: 3
parent_spec:
  name: "backlog"
  url: ".agents/skills/nn-dev-backlog/blueprint/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Backlog"
---

# NN Idea

Open ideas: one line, no scoring, no analysis. Triage turns an idea into an Item.
An idea whose reopening condition is already written down is a decision, not an idea; those are
listed in the comment block after the open ideas and are not waiting for anyone.

## NN Idea: Merkle style incremental invalidation when a source sha256 changes
captured:: 2026-10-31

## NN Idea: Distributed or remote submodels with URL origins
captured:: 2026-10-31

## NN Idea: Workspace maturity lifecycle beyond draft active archived
captured:: 2026-10-31

## NN Idea: External discovery channels - OpenCode ecosystem listing, Docs7 mirror, OpenCode web onboarding hint
captured:: 2026-10-31

## NN Idea: innfo URI scheme and deep links (overlaps knowledge-unit-address, confirm the need first)
captured:: 2026-10-31

## NN Idea: Remember a reuse import-guard decision so a later --scan stops re-flagging the same duplicate
captured:: 2026-11-12

## NN Idea: Near-duplicate guard for an incoming binary (needs a converted body before the guard runs; today only exact raw bytes match)
captured:: 2026-11-12

## NN Idea: Procedures bluepriNNt guidance - tell the authoring agent not to set output_status a priori (the field is a free string and a shipped model had every step at verificado before any run)
captured:: 2026-11-14

## NN Idea: Per-delegate token and cost metering for every phase that launches subagents - each delegate reports its own input, output and cached tokens on completion and the orchestrator aggregates them against a dated rate table, so an estimate becomes a measured figure
captured:: 2026-11-15
refines:: Wanted first by nn-dev-multimodel-review, whose preflight can only estimate, but the same gap exists in every apply, audit and analysis phase that fans out. Needs a decision on how a runtime that does not report usage is represented, and on where the ledger lives (per run, per session or per repo).

## NN Idea: coNNtent animation unification - move animation template code out of every episode into the domain library so an episode holds data only
captured:: 2026-11-19
refines:: An episode declares asset:: component:<name> plus inputs:: and ships no per-episode kit.js, harness.js, gsap.min.js or score.wav. The engine side shipped with #612 and the tracker odd/tasks/conntent-animation-unify.md is closed. Waits for a real episode to justify it, which is a cost, not missing code.

# NN Idea



<!-- Deferred decisions, after the open ideas above. Each names the condition that reopens it. They are not untriaged ideas: they have a written verdict and a trigger. Splitting them out turned a 22-item inbox pile into 10 open ideas and 12 decisions. -->

## NN Idea: Product site generated from an iNNfo blueprint
captured:: 2026-11-16
reopens_when:: the first real external user exists. A marketing site for zero readers is maintenance without payoff.

## NN Idea: Changeset approval (approved_by, approve and request-changes artifacts)
captured:: 2026-11-16
reopens_when:: a second person writes changesets. Today the approver and the author are the same person and an unread field would be a dead map.

## NN Idea: Archive and GC rules for writeOnce
captured:: 2026-11-16
reopens_when:: the writeOnce GC policy is revisited. Only planGc has no archive rule (nn-core/src/writeOnce/plan.ts:27); the rest of the old item was never verified.

## NN Idea: Migrate local specializations onto canonical templates
captured:: 2026-10-31
reopens_when:: never, unless no-backwards-compat is dropped; the two conflict by design.

## NN Idea: OKF trustFor and stale_after fields
captured:: 2026-10-31
reopens_when:: a consumer exists.

## NN Idea: Console builder d22 - avoid repeated full HTML renders in the export size degradation
captured:: 2026-11-14
reopens_when:: heap and time are measured on a near-100 MB domain. See decision D22 in openspec/analysis/2026-11-14-console-builder-review.

## NN Idea: Console builder d23 - bounded retry on EPERM, EBUSY and EACCES for the atomic rename in writeConsole
captured:: 2026-11-14
reopens_when:: a real EPERM, EBUSY or EACCES is observed in the field. Model it on persistAtomic in apply-change.ts (issue 188) and refuse the copy fallback. See decision D23.

## NN Idea: Conditional field transitions (requires) - the deferred half of declared transitions
captured:: 2026-11-21
reopens_when:: a written subject rule exists (which elements, how they aggregate), the affirmative verdict supersedes a rejection, the element hash excludes the gated field, and applicability is bound to the gates configured for the model rather than merely declared by the bluepriNNt. As specified in the 2026-11-21 review it was unsatisfiable or wrong four ways: the coNNtent script gate is per Scene element and not on the Video; the condition ignored the verdict, so a rejection satisfied it; the hash covered status, so a gated move rewrote the hash it was gated on; and the engine writes approved itself, so an autopilot domain with no gates would be blocked. Human-only approval stays where it is enforced today, changeset/gates.ts and the coNNtent gate resolver.

## NN Idea: A2UI (agent-to-UI) as host-side rendering of an edit descriptor
captured:: 2026-11-27
reopens_when:: a host that renders A2UI natively exists, the descriptor round-trip has passed, and that host can demonstrably not show the view. Deferred by the 2026-11-27 four-provider review: no role as a knowledge-unit definition format (the boundary is authority, not authorship), no renderer or live loop inside nn-console.bundle.js (offline, file://, zero network), and no catalog generated from ui-kit.js (the export block mixes constants, helpers and imperative DOM factories, ui-kit.js:5276-5344). It survives only as a rendering comparison over a plain JSON edit descriptor. Carries D4 step 2, D8, D10, D11 and D12 of that review.

## NN Idea: Wrap the console single-view export as an MCP App
captured:: 2026-11-27
reopens_when:: openspec/changes/console-save-in-place and the import_console requirement in procedure-runner-ux have landed AND the round trip still costs the person work. export-console.mjs --view <id> already emits a self-contained HTML of one custom view, close to what MCP Apps want (ui:// resource, sandboxed iframe, JSON-RPC over postMessage), and it would remove the copy-paste of drafts to the agent. Blocked also by host support (Claude Code, Codex CLI and Gemini CLI do not render MCP Apps) and by reconciling the console embedded CSP hashes with _meta.ui.csp.

## NN Idea: Draft intake validation and an actor stamp
captured:: 2026-11-27
reopens_when:: a second producer exists (an agent-facing edit surface, or a second person writing changesets). normalizeDraft coerces an unknown kind to comment (review.js:109) and initialDrafts skips addDraft entirely (review.js:244); drafts carry no actor field, yet the same channel carries human-only kinds (verdict, run_start, run_handoff, review.js:22). Today the only producer is the console itself. Must then answer whether a person may record a verdict through an agent channel and what user-activation evidence the server verifies.

## NN Idea: Version the draft record per kind and make draft ids collision-safe
captured:: 2026-11-27
reopens_when:: the first second producer, or the first observed encoding collision. The draft record already crosses a process boundary (_changes_NN.md, import_console, initialDrafts) but its tag and relation encodings are ad hoc and nextDraftId derives ids from the existing list. With one producer and one writer there is nothing to collide with.

# NN Item

Triaged work, verified against the code, not against a title. Every `verdict:: current` item names
its citation; `obsolete` names what shipped or where it went. Items marked `shipped` and `retired`
are kept only because their evidence is still useful for a later audit; they are not a to-do list.

## NN Item: rename-address-destruction
value:: H
effort:: S
risk:: H
status:: in-progress
lane:: light
verdict:: current
evidence:: Verified 2026-12-04 at 659904f1d. iNNfo/packages/nn-core/src/references.ts:9-20 returns the bare display name for any value whose slugify matches, and slugify drops the leading @, so an address @warhammer-40k is treated as a bare name and destroyed. iNNfo/packages/nn-core/src/mutate.ts:2258-2264 delegates reference fields there and :2282-2288 assigns the bare name to relationships[].target. The post-apply validator then rejects the changeset with ADDRESS_MALFORMED and appliedCount 0, so renaming a referenced element is impossible. iNNfo/packages/nn-core/tests/rename-propagation.test.ts:103-125 asserts the current behaviour, encoding the bug.
done_when:: A type:: reference or knowledge field holding an address survives rename_element unchanged; qualified and bare forms keep their display-name rewrite; relationships[].target addresses survive; the changeset applies with appliedCount > 0; the test suite pins the address contract and the archive case is red when the fix is reverted.
ref:: cogNNitive-web#31

## NN Item: skew-counts-terminal-models
value:: H
effort:: S
risk:: H
status:: in-progress
lane:: light
verdict:: current
evidence:: Verified 2026-12-04 at 659904f1d. iNNfo/packages/nn-core/src/domain/skew.ts:60-126 groups models by parent_spec name and never reads status, so delivered and archived models still count toward BLUEPRINT_VERSION_SKEW. A domain that keeps delivered work under an older pin can never satisfy the one-version-per-blueprint invariant, which makes the diagnostic permanently red and teaches everyone to ignore it. The same file derives the version from parent_spec.name while produce refuses by blueprint_version.
done_when:: A domain with one live model on the installed version and one delivered model on an older version reports no skew; two live models on different versions still report and name only the live ones; a blueprint whose models are all archived reports nothing; the status filter is removed by a test that turns red.
ref:: cogNNitive-web#38

## NN Item: catalog-provider-merge-erases-credentials
value:: H
effort:: S
risk:: M
status:: retired
lane:: light
verdict:: obsolete
evidence:: Closed 2026-12-04 by the decision b3 asked for: the merge is coNNtent-only. Neither mergeCatalogs nor providerCredentialKeys nor assertCredentialResolvable exists anywhere in cogNNitive, across iNNfo/packages, skills/ and scripts/; nn-core does not model Providers at all, and the only provider-like concept it carries is the folder name in writeOnce/fs.ts:218. The shallow merge with { ...reference.providers, ...(overlay?.providers || {}) } lives at iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/catalog.mjs:329 in the coNNtent domaiNN, which is where the fix belongs. Carried into _bluepriNNts/coNNtent_NN/handoff/handoff_2026-12-04_coNNtent-issues.md as the highest-value item on that list: the mechanism is one Provider block away from erasing a credential.
done_when:: Satisfied by the coNNtent-only branch.
ref:: cogNNitive-web#35

## NN Item: lineage-audit-ignores-blueprint-version
value:: M
effort:: S
risk:: M
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-04 at 659904f1d. skills/nn-preflight/scripts/lineage-audit.js:116 builds each model with parentUrl: doc.fm.parent_spec.url and nothing else, and :219 classifies through that URL. parent_spec.url points at main for every model in a domain, so every model resolves as current and the sanctioned update path silently no-ops.
done_when:: The pinned version is read from blueprint_version; parent_spec.name and url only identify the blueprint; a model with no blueprint_version is classified unpinned rather than assumed current; a test proves a domain behind its installed blueprint produces a non-empty plan.
ref:: cogNNitive-web#34

## NN Item: regen-install-races-back-to-back-merges
value:: M
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-04 at 659904f1d. .github/workflows/ci.yml runs npm ci inside the regen job (around :471) and the write-back then regenerates on the tip of main, so a dependency-adding PR merged seconds after another reaches the regeneration with an install that predates it. Observed on 2026-12-01: runs 46613814905 and 46613835566 failed with Cannot find module lucide-static/package.json while the run for the dependency PR itself passed.
done_when:: The regen job installs after it has settled on the commit it regenerates, or acts strictly on the triggering SHA and lets the newest run own the write-back; a test or a workflow assertion pins it.
ref:: #1171

## NN Item: reserved-heading-test-is-inert
value:: M
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-04 at 659904f1d. The test exempts reserved structural headings from concept drift warnings in iNNfo/packages/nn-mcp/test/concept-drift-and-gate.test.ts uses headings (index, matrices, Agent Modification) that never reach the concept-drift loop, so deleting the exemption at iNNfo/packages/nn-mcp/src/tools/validate.ts:618 leaves the test green. A test that stays green when the behaviour is deleted is worse than no test.
done_when:: The test uses headings that do reach the concept-drift loop, and removing the exemption turns it red.
ref:: #1216(b)

## NN Item: package-manifest-dependencies
value:: M
effort:: M
risk:: M
status:: retired
lane:: heavy
verdict:: obsolete
evidence:: Retired 2026-12-04 by PR #1272 (head c1f05bace). The declaration half landed: PackageManifest gains `dependencies?: readonly PackageDependency[]` (name plus version range), `validatePackageManifest` validates it only when present so an old package stays valid, and it rejects a self-dependency, a duplicate name, an empty name or version, and a malformed range, each naming the entry. Delta: openspec/changes/blueprint-package/specs/template-package-structure "A Package Declares The Blueprints It Needs". Code: iNNfo/packages/nn-core/src/validator/packageManifest.ts:143-176. The original done_when bundled resolution with declaration; resolution (the installer reading the lock, and business_NN installing its sub-blueprints by digest instead of copying them) was deliberately left out of #1272 because it needs the maintenance decision on where byte-copies stop. No item tracks it yet: when it is picked up, open it as a new item, because nothing in the installer reads `dependencies` today.
done_when:: Superseded: the declaration half is met by PR #1272; the resolution half moves to its own item.
ref:: #1216(c), PR #1272

## NN Item: simulation-baseline-unverified
value:: L
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-04. test/simulation/run-all.mjs exists and still reports seven failures (S01 canonical entrypoint, S01 delete-outside-app, S01 rename-cited-heading, S01 query-string citation, S05 delete-cited-row, S05 duplicate keys, S07 shipped workspace parses). The writer of #1215 claimed they fail identically on origin/main and nobody re-ran that on a clean install, so pre-existing versus introduced is unknown.
done_when:: The same command runs on a clean origin/main install, the two failure lists are diffed, and each failing step is classified pre-existing (then fixed or given its own issue) or introduced by #1215 (then fixed).
ref:: #1216(a)

## NN Item: okf-export-projector
value:: M
effort:: M
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: Re-verified 2026-12-04: no export-okf script, procedure or skill exists in scripts/. iNNfo/packages/nn-core/src/parser/yaml.ts:193-202 has no type normalizer and validator/content.ts:443-457 only warns. Spec and code still disagree on a root index.md (iNNfo_V_0-2-2_NN.md:690-711 against workspace.ts:331).
merged_from:: okf-type-frontmatter, okf-index-md, okf-version
done_when:: One command projects a workspace to OKF, the frontmatter and index rules match the spec, and a test pins the projection for a fixture workspace.
batch:: b4e-okf-export

## NN Item: blueprints-per-unit-pins
value:: H
effort:: M
risk:: H
status:: open
lane:: heavy
verdict:: current
evidence:: Re-verified 2026-12-04 at 659904f1d. scripts/blueprint-catalog.mjs:141-158 makeReleaseTagResolver still returns the newest tag whose per-unit tree matches HEAD (tags.find over the full list), so an unchanged unit is always pinned to the last release. scripts/release/blueprint-versions.js:249-262 stampCatalog still writes the batch tag into every entry of every catalog. The decision recorded in blueprints-release-granularity is not executed.
done_when:: A release that changes only coNNtent moves only coNNtent manifest pin and catalog release_tag while the other units keep theirs; versions.json for an unchanged unit still names the release that last changed it; a PR that edits a blueprint directory without bumping its blueprint_version fails spec-integrity; node scripts/release/plan-auto-tags.js still plans one blueprints-v* tag for that commit.
batch:: b6-on-hold-blueprints

## NN Item: channel-drift-gate-shape
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: Re-verified 2026-12-04: the gate passes vacuously because the committed snapshot carries no released pin, and scripts/release/channel-drift.js:28 hardcodes the five key names, so RELEASE_TAG_RE stays correct but the per-entry assertion is still missing. Per the 2026-11-28 decision this gate is the enforcement of per-unit pins, so it moves with blueprints-per-unit-pins.
done_when:: The gate fails on a deliberately moved pin in a fixture, one per failure kind (an entry pinned to a tag that is not the release that last changed that unit, a tag whose tree does not carry the entry bytes, a released entry with no commit), and CI runs it blocking.
batch:: b6-on-hold-blueprints

## NN Item: blueprint-status-repair
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: Re-verified 2026-12-04: skills/nn-skills-lifecycle/scripts/skills-manager.js:11550 prints repair: update --blueprint <name> for an outdated blueprint, so the line shipped. What is missing is the gate: a search for repair: across the test files still returns nothing, and the three row kinds (manifest blueprint, catalog blueprint, untracked blueprint) reach their detail by three different paths.
done_when:: Every outdated line in status is followed by the exact command that repairs it, and a test pins that pairing.
batch:: b6-on-hold-blueprints

## NN Item: a2ui-d2-edit-projection
value:: H
effort:: M
risk:: M
status:: open
lane:: light
verdict:: current
evidence:: kuModalTarget computes the whole edit projection (field definition, widget, options, precondition) but is trapped inside the console controller and guarded on UI.EditModal (review.js:832-961, guard at :835). Every external edit option (the descriptor round-trip, an MCP App, A2UI) needs that projection as data, which makes it the shared prerequisite. connectionsFor (review.js:966-985) is already a pure reduction a producer can precompute. Not re-verified against the current console bundle on 2026-12-04: the file moved with recent console work, so re-derive the line numbers before acting.
done_when:: One exported pure function turns (schema, model, anchor) into an edit descriptor for every target variant (field, matrix cell, relation retarget, __name, __description), the console modal consumes it instead of recomputing it, and a test pins one case per variant.

## NN Item: step-request-interactive-input
value:: H
effort:: M
risk:: M
status:: open
lane:: light
verdict:: unverifiable
evidence:: openspec/changes/step-request/specs/executions/spec.md still defines a Step Request as a record the runner consumes, with a declared lifecycle, a seq precondition and a queue (procedure_pending) that an agent drains, and it still has no request kind the runner presents as an interactive control. The console side (render-procedure-stepper.js rendering select and multiselect) could not be re-verified on 2026-12-04 because the file moved with recent console work. The contract half is current; the console half needs a fresh look.
done_when:: step-request gains one request kind whose payload declares flat options, the console stepper renders it as a control instead of text, an agent can answer it over MCP, and the choice is recorded as that run request outcome.
ref:: openspec/changes/step-request

## NN Item: blueprint-mirror-freshness
value:: M
effort:: S
risk:: M
status:: retired
lane:: heavy
verdict:: obsolete
evidence:: Retired 2026-12-04. The mechanism is a cogNNitive release concern, but the unit it guards (a coNNtent package copied into cogNNitive-web) is no longer published from this repo: run-release.js now mirrors the release paths and 15 non-core blueprints left in 77515ce28. Decide it in the release work that owns the new distribution, not here.
done_when:: A post-release check diffs the mirrored paths and fails naming the first divergent file, and once pins are per unit it also compares each blueprint at its own pin, not only at the batch tag.
batch:: b6-on-hold-blueprints

## NN Item: component-html-single-source
value:: M
effort:: S
risk:: L
status:: retired
lane:: heavy
verdict:: obsolete
evidence:: Retired 2026-12-04. The six pairs it named (library/components/<name>/index.html against skills/nn-conntent/slots/<name>.html) live in the coNNtent domaiNN at _bluepriNNts/coNNtent_NN/specs/bluepriNNts/coNNtent/, verified 2026-12-04: both directories exist there and not here. Carried into the coNNtent handoff record as a propagation rule, not as a cogNNitive item.
done_when:: A test asserts byte equality for every component/slot pair, and one side is generated rather than edited.
batch:: b6-on-hold-blueprints

## NN Item: coNNtent-procedures
value:: M
effort:: M
risk:: M
status:: shipped
lane:: heavy
verdict:: obsolete
evidence:: Shipped and archived 2026-11-28; the procedure files now ship from the coNNtent domaiNN. Kept for history only.
ref:: #807
done_when:: Satisfied.

## NN Item: closing-record-2026-12
value:: L
effort:: S
risk:: L
status:: retired
lane:: light
verdict:: obsolete
evidence:: A closing record, not a work item. Fifteen items were shipped or decided before 2026-12-04 and their per-item evidence blocks were compacted into this single row to keep the open set readable. Shipped: coNNtent-procedures (#807, f431b8a70); conntent-manifest-membership (e79cbb7ce, manifest/source.yaml:85-88, pinned by verify-inventory.test.js:186-211); blueprints-release-granularity (decided 2026-11-28 by maintainer grill, executed by blueprints-per-unit-pins); workspace-frozen-blueprints-render (retired, frozen_blueprints deleted by e79cbb7ce); blueprint-package-resolver (findBlueprintPackage in video-scope.mjs:84-98, now in the coNNtent domaiNN); a2ui-d7-authority-boundary and a2ui-d9-no-renderer-in-bundle (Rules G and F in .agents/skills/nn-console-kit/SKILL.md section 1); dev-process-friction-d01 through d09 (batches dev-process-friction-b1 to b6, all 2026-12-01, see openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md). Git history carries the full evidence: git log -- openspec/backlog_NN.md.
merged_from:: coNNtent-procedures, conntent-manifest-membership, blueprints-release-granularity, workspace-frozen-blueprints-render, blueprint-package-resolver, a2ui-d7-authority-boundary, a2ui-d9-no-renderer-in-bundle, dev-process-friction-d01-release-guard, dev-process-friction-d02-regen-auto-merge, dev-process-friction-d03-light-lane-auto-merge, dev-process-friction-d04-worktree-hydrate, dev-process-friction-d05-skill-light-lane, dev-process-friction-d06-blueprint-json-generated, dev-process-friction-d07-regen-must-commit, dev-process-friction-d08-brief-check, dev-process-friction-d09-ci-dead-code
done_when:: Never: this row records closures, it does not schedule work. Verified 2026-12-04 that every commit it cites is reachable from main.


# NN Batch
## NN Batch: b1-p0-integrity
order:: 62
lane:: light
items:: rename-address-destruction, skew-counts-terminal-models
risk:: H
state:: in-progress
note:: Two P0 defects that break shipped behaviour, one isolated branch each, neither touching the other files. Started 2026-12-04. rename-address-destruction runs in session/p0-rename-address, skew-counts-terminal-models in session/p0-blueprint-skew.

## NN Batch: b2-tracker-honesty
order:: 63
lane:: light
items:: lineage-audit-ignores-blueprint-version, reserved-heading-test-is-inert, regen-install-races-back-to-back-merges
risk:: M
state:: planned
note:: Three defects whose common thread is a check that reports success when it should not: an update that says current, a test that stays green when its behaviour is deleted, a job that regenerates against an install it did not make. Highest value per line on this list after b1.

## NN Batch: b3-coNNtent-boundary
order:: 64
lane:: light
items:: catalog-provider-merge-erases-credentials
risk:: M
state:: done
note:: Closed 2026-12-04. The merge is coNNtent-only: no mergeCatalogs, providerCredentialKeys or assertCredentialResolvable exists anywhere in cogNNitive, and nn-core has no Provider concept. The item is retired; the defect is carried into the coNNtent handoff as its highest-value entry.

## NN Batch: b4e-okf-export
order:: 55
lane:: heavy
items:: okf-export-projector
risk:: M
state:: planned
note:: Unblocked and independent of the blueprint work. Was order 55 before the release work took 56 to 61; kept its order so it is picked next among the heavy items.

## NN Batch: b6-on-hold-blueprints
order:: 53
lane:: heavy
items:: blueprints-per-unit-pins, channel-drift-gate-shape, blueprint-status-repair
risk:: H
state:: planned
note:: Trimmed 2026-12-04: two of its five items were retired (blueprint-mirror-freshness and component-html-single-source now live with the coNNtent distribution), so the batch could not run as written. What remains is one atomic release-shape change plus the gate that enforces it plus the status line that says what to run. Still one isolated batch, still run in series.

## NN Batch: b7-package-dependencies
order:: 65
lane:: heavy
items:: package-manifest-dependencies
risk:: M
state:: done
note:: Landed as PR #1272: the manifest declares dependencies and the validator judges the declaration. What the batch note expected of the installer (resolving the declaration through the lock) did not ship and has no item: it is blocked on the maintenance decision about where byte-copies stop, so it starts as a new item when it is picked up.

## NN Batch: b8-console-data-model
order:: 66
lane:: light
items:: a2ui-d2-edit-projection, step-request-interactive-input
risk:: M
state:: planned
note:: Both are console-adjacent and both need their line numbers re-derived first: the console code moved after these items were written. Not urgent; they add authoring capability, they do not repair anything.

## NN Batch: b9-simulation-baseline
order:: 67
lane:: light
items:: simulation-baseline-unverified
risk:: L
state:: planned
note:: Cheap and honest: run the suite on a clean origin/main and classify the seven failures. Might close items nobody knows are open.

