---
level: 3
parent_spec:
  name: "backlog"
  url: ".agents/skills/nn-dev-backlog/blueprint/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Backlog"
---

# NN Idea

## NN Idea: coNNtent animation unification, T3 - move animation template code out of every episode into the domain library, so an episode holds data only (`asset:: component:<name>` plus `inputs::`) and ships no per-episode `kit.js`, `harness.js`, `gsap.min.js` or `score.wav`; templates are promotable to the blueprint later by an explicit act. Waits for a real episode to justify it. The engine side (validated `inputs::`, library components, input-driven review staleness) shipped with #612; tracker `odd/tasks/conntent-animation-unify.md` is closed, specs S4 and S5
captured:: 2026-11-19

## NN Idea: Product site generated from an iNNfo blueprint (deferred until the first real external user exists; building a marketing site for zero readers is maintenance without payoff)
captured:: 2026-11-16

## NN Idea: Changeset approval (approved_by, approve and request-changes artifacts) (deferred until a second person writes changesets; today the approver and the author are the same person, and an unread field would be a dead map)
captured:: 2026-11-16

## NN Idea: Archive and GC rules for writeOnce (only planGc has no archive rule at nn-core/src/writeOnce/plan.ts:27; the rest of the old item was never verified, so it was demoted rather than briefed)
captured:: 2026-11-16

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

## NN Idea: Migrate local specializations onto canonical templates (deferred, conflicts with no-backwards-compat)
captured:: 2026-10-31

## NN Idea: OKF trustFor and stale_after fields (deferred, no consumer yet)
captured:: 2026-10-31

## NN Idea: Remember a reuse import-guard decision so a later --scan stops re-flagging the same duplicate
captured:: 2026-11-12

## NN Idea: Near-duplicate guard for an incoming binary (needs a converted body before the guard runs; today only exact raw bytes match)
captured:: 2026-11-12

## NN Idea: Procedures bluepriNNt guidance - tell the authoring agent not to set output_status a priori (the field is a free string and a shipped model had every step at verificado before any run)
captured:: 2026-11-14

## NN Idea: Console builder (console-builder-d22): avoid repeated full HTML renders in the export size degradation, but only after measuring heap and time on a near-100 MB domain; see openspec/analysis/2026-11-14-console-builder-review/consolidated-plan-and-verdict.md decision D22
captured:: 2026-11-14

## NN Idea: Console builder (console-builder-d23): add a bounded retry on EPERM, EBUSY and EACCES to the atomic rename in writeConsole, modeled on persistAtomic in iNNfo/packages/nn-mcp/src/apply-change.ts (issue 188), and refuse the copy fallback; see openspec/analysis/2026-11-14-console-builder-review/consolidated-plan-and-verdict.md decision D23
captured:: 2026-11-14

## NN Idea: Per-delegate token and cost metering for every phase that launches subagents (general mechanism, not a review feature) - each delegate reports its own input, output and cached tokens on completion, and the orchestrator aggregates them against a dated rate table so an estimate can be replaced by a measured figure. Wanted first by nn-dev-multimodel-review, whose preflight can only estimate, but the same gap exists in every SDD apply, backlog audit and analysis phase that fans out. Needs a decision on how a runtime that does not report usage is represented, and on where the ledger lives (per run, per session or per repo).
captured:: 2026-11-15

## NN Idea: Conditional field transitions (`requires`) - the deferred half of declared transitions (design §2.5). A Field Definition would declare `requires:: {"approved": "gate:script"}`, a condition an edge must satisfy. Deferred because, as specified in the 2026-11-21 review, it was unsatisfiable or wrong: the coNNtent script gate is per Scene element, not on the Video; the condition ignored the verdict (`approved | needs-change`), so a rejection satisfied it; the element hash covers every field including `status`, so a gated move rewrites the hash it was gated on; and the engine writes `approved` itself, so an autopilot domain with no gates would be blocked. Reopens only with a written subject rule (which elements, how they aggregate), the current affirmative verdict with supersession, a hash that excludes the gated field, and applicability bound to the gates configured for the model rather than merely declared by the bluepriNNt. Human-only approval stays where it is enforced today: `changeset/gates.ts` and the coNNtent gate resolver.
captured:: 2026-11-21

## NN Idea: A2UI (agent-to-UI) as host-side rendering of an edit descriptor - deferred by the 2026-11-27 four-provider review. It gets no role as a knowledge-unit definition format (the boundary is authority, not authorship), no renderer or live loop inside `nn-console.bundle.js` (offline, `file://`, zero network), and no catalog generated from `ui-kit.js` (the export block mixes constants, helpers and imperative DOM factories that take a `doc` and callbacks, `ui-kit.js:5276-5344`). It survives only as a rendering comparison over a plain JSON edit descriptor, in a named host that renders A2UI natively. This idea carries D4 step 2, D8, D10, D11 and D12 of that review. Reopens when a host exists, the descriptor round-trip has passed, and that host's own UI is demonstrably insufficient.
captured:: 2026-11-27

## NN Idea: Wrap the console's single-view export as an MCP App - `export-console.mjs --view <id>` already produces a self-contained HTML of one custom view, which is close to what MCP Apps wants (`ui://` resource, sandboxed iframe, JSON-RPC over `postMessage`). It would put a view like the coNNtent Pipeline inside Claude, ChatGPT or VS Code and remove the copy-paste of drafts to the agent. Deferred behind `openspec/changes/console-save-in-place` and the `import_console` requirement in `procedure-runner-ux`, which close the same loop with a file and no iframe. Also blocked by host support (Claude Code, Codex CLI and Gemini CLI do not render MCP Apps) and by reconciling the console's embedded CSP hashes with `_meta.ui.csp`. Reopens when those two changes have landed and the round trip still costs the person work.
captured:: 2026-11-27

## NN Idea: Draft intake validation and an actor stamp - `normalizeDraft` coerces an unknown `kind` to `comment` (`review.js:109`) and `initialDrafts` skips `addDraft` entirely (`review.js:244`); drafts carry no actor field, yet the same channel carries human-only kinds (`verdict`, `run_start`, `run_handoff`, `review.js:22`). Today the only producer is the console itself, so the exposure is theoretical. Deferred as high risk for the value it returns now: it becomes worth doing when a second producer exists (an agent-facing edit surface, or a second person writing changesets), and it must then answer whether a person may record a verdict through an agent channel and what user-activation evidence the server verifies.
captured:: 2026-11-27

## NN Idea: Version the draft record per kind and make draft ids collision-safe - the draft record already crosses a process boundary (the `_changes_NN.md` artifact, `import_console`, `initialDrafts`), but its tag and relation encodings are ad hoc and `nextDraftId` derives ids from the existing list. Deferred: with one producer and one writer there is nothing to collide with, and versioning a contract nobody else consumes is a dead map. Reopens with the first second producer, or with the first observed encoding collision.
captured:: 2026-11-27

# NN Item
## NN Item: okf-export-projector
value:: M
effort:: M
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: No export-okf script, procedure or skill exists; iNNfo/packages/nn-core/src/parser/yaml.ts:193-202 has no type normalizer and validator/content.ts:443-457 only warns. Spec and code disagree on a root index.md (iNNfo_V_0-2-2_NN.md:690-711 against workspace.ts:331).
merged_from:: okf-type-frontmatter, okf-index-md, okf-version
batch:: b4e-okf-export

## NN Item: coNNtent-procedures
value:: M
effort:: M
risk:: M
status:: shipped
lane:: heavy
verdict:: obsolete
ref:: #807
evidence:: Shipped and archived 2026-11-28: the blueprint declares both ids (iNNfo/specs/bluepriNNts/coNNtent/spec_NN.md:22-25) and ships procedures/draft_scene_visuals_procedures_NN.md and procedures/produce_video_procedures_NN.md, and test/blueprint-procedures.test.mjs resolves the folder. PR #807 (merge f431b8a70) shipped both on V_0-31-0; the blueprint is now V_0-32-7. The residual smoke run stays unverified: nothing recorded here proves a real series ran end to end.
done_when:: The coNNtent blueprint declares and ships a procedures/ folder with two generic procedures promoted from video_NN: draft-scene-visuals (cleaned of series, language, vendor and machine specifics, and carrying the pre-draft gate that clean screenshots and rendered HyperFrames clips must exist under assets/<slug>/media/ before the draft JSON or build-draft-html.mjs) and produce-video (a router that lists series through their scope documents and hands off to the procedure each series declares). select-news is not shipped here: it moves to the iNNbox_NN domain, which specializes in acquiring sources. A test asserts the folder is declared and every shipped procedure resolves, and the blueprint version is bumped and repinned. Open decisions before the change: procedure language, file naming against the video-template requirement, and whether the gate also becomes a hard check in build-draft-html.mjs.
batch:: b5d-conntent-procedures

## NN Item: conntent-manifest-membership
value:: H
effort:: S
risk:: H
status:: shipped
lane:: heavy
verdict:: obsolete
evidence:: Shipped 2026-11-26 in e79cbb7ce ("feat(manifest): declare coNNtent as a blueprint unit and drop the frozen section"): `manifest/source.yaml:85-88` declares coNNtent with `ref_key: blueprints`, so the manifest renderer, `status` and `update` all see it. The "explicit package marker" clause is subsumed rather than missing: the manifest entry plus the unit's own `blueprint.json` are the marker, and `installEmbeddedSkills` already projects `coNNtent/skills/nn-conntent`. The declaration is pinned by `verify-inventory.test.js:186-211`, which asserts `source.yaml` declares exactly the 9 Core bluepriNNts.
done_when:: coNNtent is declared with an explicit package marker, `status` reports it, and a test asserts the declaration matches `catalog.json`'s `embedded_skills`.
batch:: b6-on-hold-blueprints

## NN Item: blueprints-release-granularity
value:: H
effort:: M
risk:: H
status:: shipped
lane:: heavy
verdict:: obsolete
evidence:: DECIDED 2026-11-28 by the maintainer grill. The shape, in one sentence: one `blueprints-v*` key keeps naming the release, and the granularity moves into a per-unit pin, so each blueprint carries its own tag and commit and the pin is the tag of the release that last changed that unit, which does not move while its bytes do not change. Verified consequences: `release-keys.js` does not change (`blueprints` keeps `iNNfo/specs` + `manifest/source.yaml`, with `catalog.json` still excluded); `makeReleaseTagResolver` must return the oldest tag of the contiguous run whose per-unit tree equals HEAD instead of the newest matching one (`blueprint-catalog.mjs:144-151`, current behaviour pinned by `blueprint-catalog.test.mjs:226`); `stampCatalog` (`blueprint-versions.js:238-254`) must stamp only the units the release moved; `writeVersionLists` must skip the upsert for an unchanged unit; `assemble-manifest` (`assemble-manifest.js:327-337`) must retain the previous ref and commit per blueprint, and its regression guard must read the highest previous blueprint version instead of `prev.blueprints[0]`; `channel-drift` keeps its key list and becomes the enforcement. The per-PR bump is the companion rule: a PR that changes a tracked file under `iNNfo/specs/bluepriNNts/<name>/` must also change `blueprint.json`'s version. Accepted cost: the batch tag stops guaranteeing a combination, so a manifest may name `procedures@A` + `domaiNN@B`, and the manifest and catalog stop being uniform. No `depends_on` is introduced: nothing declares cross-unit compatibility today (`catalog.json` has no such field and `assertBlueprintCompatibility` validates name and version inside one unit). The seven blocked items were re-checked against the code: `conntent-manifest-membership`, `blueprint-package-resolver` and `workspace-frozen-blueprints-render` were already shipped or obsolete; `blueprint-mirror-freshness` and `component-html-single-source` unblock unchanged; `blueprint-status-repair` shrinks to its test; `channel-drift-gate-shape` becomes this decision's gate. Execution moves to `blueprints-per-unit-pins`. Reopens only on (a) a real cross-unit incompatibility incident, solved with `depends_on` and never with per-blueprint keys, or (b) a consumer that needs to address one unit by its own tag. A slow or failed single `blueprints` leg does not reopen it.
done_when:: the session records which shape wins, and the release table, the manifest renderer and `scripts/release/release-keys.js` agree with it.
ref:: #1010
batch:: b6-on-hold-blueprints

## NN Item: blueprint-mirror-freshness
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: UNBLOCKED 2026-11-28 by the `blueprints-release-granularity` decision. `run-release.js` copies the release paths into a fresh clone of cogNNitive-web and `scripts/lib/publish-web-tree.js` `copyDistributionPath` removes the destination first, so the second tree is a mirror and not an edit surface. Nothing compares the two after a release; a post-release diff of `cogNNitive@tag` against `cogNNitive-web@tag` costs about 30 lines and catches a mirror that silently stopped updating.
done_when:: a post-release check diffs the mirrored paths and fails naming the first divergent file, and once pins are per unit it also compares each blueprint at its own pin, not only at the batch tag.
batch:: b6-on-hold-blueprints

## NN Item: blueprint-status-repair
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: UNBLOCKED 2026-11-28 by the `blueprints-release-granularity` decision. Half of it already shipped: an outdated blueprint now prints `repair: update --blueprint <name>` (`skills-manager.js:2821`) and `blueprintVerdict` repeats the command in `detail` (`blueprint-provenance.js:602`), so the `1875-1889` loop this item named no longer exists as written. What is missing is the gate, not the line: no test asserts the pairing (a search for `repair:` across the test files returns nothing), and the three row kinds — manifest blueprint, catalog blueprint, untracked blueprint — reach their `detail` by three different paths.
done_when:: every `outdated` line in `status` is followed by the exact command that repairs it, and a test pins that pairing.
batch:: b6-on-hold-blueprints

## NN Item: workspace-frozen-blueprints-render
value:: M
effort:: S
risk:: M
status:: retired
lane:: heavy
verdict:: obsolete
evidence:: Retired 2026-11-28. The concept was removed instead of rendered: e79cbb7ce ("feat(manifest): declare coNNtent as a blueprint unit and drop the frozen section") deleted `frozen_blueprints` from `manifest/source.yaml`, and the assembler never iterated it anyway (`assemble-manifest.js:323` reads `source.blueprints`). `frozen` no longer appears in `source.yaml`, `assemble-manifest.js` or `channel-drift.js`, so the item's second completion branch is the one that happened and there is nothing left to render.
done_when:: the manifest either carries every frozen blueprint or the concept is removed from `source.yaml` and from the assembler.
batch:: b6-on-hold-blueprints

## NN Item: blueprint-package-resolver
value:: M
effort:: M
risk:: M
status:: shipped
lane:: heavy
verdict:: obsolete
evidence:: Shipped inside the coNNtent unit: `findBlueprintPackage` (`iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/video-scope.mjs:84-98`) tries four candidate layouts and throws `BlueprintPackageNotFoundError(candidates)`, which names every path it tried — exactly the analysed fix. `catalog.mjs:16,128` and `compile.mjs:41,68` both import it, `pipeline.mjs` too, and no `~/.agents/catalog` or `~/.agents/library` path survives anywhere outside `node_modules`. What is left is that the resolver lives inside one blueprint's embedded skill instead of a shared module, which is a coNNtent packaging question and not this item.
done_when:: one function answers "the blueprint package directory", both call sites use it, and no `~/.agents/{catalog,library}` path remains outside the installer.
batch:: b6-on-hold-blueprints

## NN Item: component-html-single-source
value:: M
effort:: S
risk:: L
status:: open
lane:: heavy
verdict:: current
evidence:: UNBLOCKED 2026-11-28 by the `blueprints-release-granularity` decision. The packaging choice it waited for is answered: the unit is the blueprint directory and the embedded skill is a projection of it (`installEmbeddedSkills` copies `<unit>/skills/<name>`), so both copies ship inside one unit and neither side is "the distributable". The six pairs are `library/components/<name>/index.html` against `skills/nn-conntent/slots/<name>.html`, confirmed for b-roll, caption, lower-third, quote, title and watermark. Which side is generated stays a coNNtent-internal call, not a release-shape one.
done_when:: a test asserts byte equality for every component/slot pair, and one side is generated rather than edited.
batch:: b6-on-hold-blueprints

## NN Item: channel-drift-gate-shape
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: current
evidence:: UNBLOCKED and reshaped 2026-11-28 by the `blueprints-release-granularity` decision. It is no longer "rewrite it if pins become per-unit shas, or relax it to advisory": per-unit pins are the decision, so this gate becomes their enforcement. Two facts constrain the shape. It passes vacuously today because the committed snapshot carries no released pin. And `RELEASE_TAG_RE` (`scripts/release/channel-drift.js:28`) hardcodes the five key names, which stays correct because no key is added — the work is not the regex but the per-entry assertion.
done_when:: the gate fails on a deliberately moved pin in a fixture, one per failure kind — an entry pinned to a tag that is not the release that last changed that unit, a tag whose tree does not carry the entry's bytes, and a released entry with no commit — and CI runs it blocking.
batch:: b6-on-hold-blueprints

## NN Item: blueprints-per-unit-pins
value:: H
effort:: M
risk:: H
status:: open
lane:: heavy
verdict:: current
evidence:: The execution of `blueprints-release-granularity`, decided 2026-11-28. Five places move one rule. (1) `makeReleaseTagResolver` (`blueprint-catalog.mjs:137-152`) returns the newest tag whose per-unit tree matches HEAD, which for an unchanged unit is always the last tag; it must return the oldest tag of that contiguous run, i.e. the release that last changed the unit, and its test (`blueprint-catalog.test.mjs:225-227`) asserts the opposite today. (2) `stampCatalog` (`blueprint-versions.js:238-254`) writes the batch tag into all 23 entries and must write only the moved ones, driven by the same changed set. (3) `writeVersionLists`/`upsertVersion` (`blueprint-versions.js:139-154,211-215`) replaces the recorded commit when a version is re-released and must leave an unchanged unit's entry alone, or `versions.json` names a different release than the manifest pin. (4) `assemble-manifest` (`assemble-manifest.js:323-348`) gives every blueprint entry `releaseTag`/`contentSha` and must retain the previous ref and commit for an unchanged unit, with the regression guard (`:187-193,214-221`) reading the highest previous blueprint version instead of `prev.blueprints[0]`. (5) One backfill pass computes the 23 pins under the new rule. `release-keys.js` and `plan-auto-tags.js` do not change: one key, one leg, one tag. The per-PR bump is the companion rule, because a byte-level fix moves the pin without changing what `blueprintVerdict` compares (`blueprint-provenance.js:578`).
done_when:: a release that changes only coNNtent moves only coNNtent's manifest pin and catalog `release_tag` while the other units keep theirs; `versions.json` for an unchanged unit still names the release that last changed it; a PR that edits a blueprint directory without bumping its `blueprint_version` fails `spec-integrity`; and `node scripts/release/plan-auto-tags.js` still plans one `blueprints-v*` tag for that commit.
batch:: b6-on-hold-blueprints

## NN Item: a2ui-d2-edit-projection
value:: H
effort:: M
risk:: M
status:: open
lane:: light
verdict:: current
evidence:: `kuModalTarget` computes the whole edit projection (field definition, widget, options, precondition) but is trapped inside the console controller and guarded on `UI.EditModal` (`review.js:832-961`, guard at `review.js:835`). Every external edit option - the descriptor round-trip, an MCP App, A2UI - needs that projection as data, so it is the shared prerequisite. `connectionsFor` (`review.js:966-985`) is already a pure reduction a producer can precompute.
done_when:: one exported pure function turns `(schema, model, anchor)` into an edit descriptor for every target variant (field, matrix cell, relation retarget, `__name`, `__description`), the console modal consumes it instead of recomputing it, and a test pins one case per variant.

## NN Item: a2ui-d7-authority-boundary
value:: M
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Shipped 2026-11-28 as Rule G in `.agents/skills/nn-console-kit/SKILL.md` section 1 (Architectural Invariants), the file an agent reads before changing the console. The rule states the boundary as authority, not authorship: the schema owns the shape, a non-authoritative presentation is allowed, and an input to the model or its validator is not.
done_when:: the rule appears where an agent reads before proposing a change (the console/MCP contract or the `apply_change` documentation) and names the boundary in one sentence.

## NN Item: a2ui-d9-no-renderer-in-bundle
value:: M
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Shipped 2026-11-28 as Rule F in `.agents/skills/nn-console-kit/SKILL.md` section 1 (Architectural Invariants), beside the bundle guardrails it belongs with. The rule allows an inert A2UI descriptor in a payload slot and forbids a renderer, a catalog generated from `ui-kit.js` and a live return channel inside the bundle; `npm run check:console-bundle` passes.
done_when:: the console invariants state that A2UI may arrive as inert JSON but never as a renderer or a live loop, and `npm run check:console-bundle` still passes.

## NN Item: step-request-interactive-input
value:: H
effort:: M
risk:: M
status:: open
lane:: light
verdict:: current
evidence:: `openspec/changes/step-request/specs/executions/spec.md` already defines a Step Request as a record the runner consumes, with a declared lifecycle, a `seq` precondition and a queue (`procedure_pending`) that an agent drains. What it does not have is a request kind the runner presents as an interactive control, so a procedure that offers choices still asks the person to type a letter. The console already renders `select` and `multiselect` in `render-procedure-stepper.js:64-65` with real buttons (`:375`), so the capability exists and only the contract is missing. This entry extends the open `step-request` change; it must not become a parallel spec.
done_when:: `step-request` gains one request kind whose payload declares flat options, the console stepper renders it as a control instead of text, an agent can answer it over MCP, and the choice is recorded as that run's request outcome.
ref:: openspec/changes/step-request

## NN Item: dev-process-friction-d01-release-guard
value:: H
effort:: M
risk:: H
status:: shipped
lane:: heavy
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D1
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b1): auto-tag now runs on !cancelled() with the four gates on push and workflow_dispatch and, on push, needs.regen.result == 'success' and pending == 'false'; auto-tag and publish-web run scripts/release/tested-sha-guard.js and act on github.sha or skip when origin/main moved; injected-failure tests in scripts/lib/regen-lane-wiring.test.js; delta spec openspec/changes/release-guard-tested-sha. Original evidence: Verified 2026-12-01 at a1a930bf: auto-tag's if (.github/workflows/ci.yml:521-528) uses always() and never reads needs.regen.result, so a regen that fails before writing outputs leaves pending empty and the tag proceeds; workflow_dispatch short-circuits all four gates despite the comment at ci.yml:514-515; auto-tag (ci.yml:549-552) and publish-web (ci.yml:359-363) fetch current origin/main instead of github.sha while main runs overlap (ci.yml:44-48).
done_when:: auto-tag requires !cancelled(), needs.regen.result == 'success' and pending == 'false' on push, and the four gates on workflow_dispatch too; auto-tag and publish-web act on github.sha or skip when origin/main moved past it; an injected-failure test (regen failing before outputs) proves no tag is cut.
batch:: dev-process-friction-b1

## NN Item: dev-process-friction-d02-regen-auto-merge
value:: H
effort:: S
risk:: M
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D2
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b2): scripts/regen-writeback.js calls planWriteBackAutoMerge after the author refusal and, only with a pending write-back and planError === null, runs gh pr merge <n> --auto --merge --match-head-commit <sha>; required checks and the pending-before-tag barrier are untouched and there is no ruleset bypass (asserted in scripts/lib/regen-writeback.test.js). Original evidence: scripts/regen-writeback.js:250-268 opens or refreshes chore/regen but never arms auto-merge; allow_auto_merge is true on the repo; 19 chore/regen PRs merged 2026-11-29..12-01 (open->merge median 10 min, max 376).
done_when:: The write-back arms gh pr merge --auto --merge on chore/regen only after the idempotence check (ci.yml:499) passes and when planError is null; required checks and the pending-before-tag barrier are unchanged; no ruleset bypass. Lands after d01.
batch:: dev-process-friction-b2

## NN Item: dev-process-friction-d03-light-lane-auto-merge
value:: H
effort:: S
risk:: M
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D3
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b3): .agents/skills/nn-dev-development/SKILL.md grants a standing authorization for the light lane — mark ready, arm gh pr merge --auto --merge, wait with gh pr checks --watch — and keeps heavy lane, UI-screenshot approval, chained PRs and a PR whose local typecheck could not run manual; the behind:0 readiness rule is gone (the ruleset sets strict_required_status_checks_policy false and pr-ready checks disjoint-from-main instead). Original evidence: SKILL.md said "Merging the PR is the maintainer's call. Ask, per PR." and required behind:0 (SKILL.md:365-366) while the ruleset sets strict_required_status_checks_policy false and pr-ready checks disjoint-from-main instead.
done_when:: The skill grants a standing authorization: a finished light PR opens Ready and arms gh pr merge --auto --merge; heavy lane, UI-screenshot approval, chained PRs and PRs whose local typecheck could not run stay manual; the behind:0 readiness rule is deleted. Lands after d01.
batch:: dev-process-friction-b3

## NN Item: dev-process-friction-d04-worktree-hydrate
value:: H
effort:: M
risk:: M
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D4
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b4): node scripts/nn-session.mjs hydrate prepares only the current checkout (refuses the primary), adopts a complete primary install only (hidden lockfile present) else runs npm ci there, links @cognnitive to the checkout, builds nn-core/nn-mcp dist only with --build; registered as the cogNNitive T3 project runOnWorktreeCreate script after merge; tests include two concurrent fresh worktrees. Original evidence: T3 project cogNNitive has defaultThreadEnvMode worktree and scripts []; nn-session relink is repo-wide, unlocked, and skips any checkout with no node_modules (scripts/nn-session.mjs:478-490), so it does nothing in a fresh T3 worktree; hydrateDependencies and relinkCore are only wired into start().
done_when:: node scripts/nn-session.mjs hydrate prepares only the current checkout (dependencies linked per entry, @cognnitive scope local) and is registered as the cogNNitive T3 project worktree setup; nn-core and nn-mcp dist are built on demand; tested with two concurrent new worktrees; the skill points to it.
batch:: dev-process-friction-b4

## NN Item: dev-process-friction-d05-skill-light-lane
value:: H
effort:: M
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D5
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b3): SKILL.md opens with an eight-step light-lane path (31 lines) that keeps one-writer-per-worktree and merge safety as preconditions; incidents, measurements and recovery playbooks moved to the sibling TROUBLESHOOTING.md; the changeset lock moved to iNNfo/packages/nn-mcp/README.md; status runs before editing and pr-overlap once after committing, both without --prs (the scripts call gh themselves), so the temp/prs.json + cmd /c ritual is gone; the one-failure-class claim now names both admitted classes. Original evidence: SKILL.md was 622 lines; pre-edit pr-overlap is a no-op because it diffs origin/main...HEAD and ignores uncommitted work (scripts/pr-overlap.mjs:65-70); pr-overlap already calls gh when --prs is omitted (pr-overlap.mjs:77-85); SKILL.md:411-413 said regen admits one failure class while ci.yml:432-434 admits two; the nn-mcp lock section (SKILL.md:231-246) is product documentation.
done_when:: The skill leads with a ~80-100 line light-lane path that keeps the one-writer-per-worktree and merge-safety preconditions; incident history and recovery playbooks move to a sibling TROUBLESHOOTING.md; the lock section moves to nn-mcp docs; nn-session status runs before editing and pr-overlap once after committing without --prs; the temp/prs.json + cmd /c ritual and the stale one-class claim are gone. Line count is a target, not a gate.
batch:: dev-process-friction-b3

## NN Item: dev-process-friction-d06-blueprint-json-generated
value:: M
effort:: S
risk:: M
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D6
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b5): scripts/generate-blueprint-manifests.mjs writes each blueprint.json from its folder and spec_NN.md frontmatter and is registered as freshness guard `blueprint-manifests` (regen lane-owned, shared artifact), so `regen.js --check` materializes it in PR CI before verify-inventory runs; it reproduces all 25 committed manifests byte for byte; scripts/generate-blueprint-manifests.test.mjs covers a version bump touching only spec_NN.md. Original evidence: verify-inventory.test.js asserts blueprint.json name, version and format_version equal the folder and spec_NN.md blueprint_version and spec_version; the version is authored twice and #1151 failed CI on that.
done_when:: A regen generator writes each blueprint.json from its folder and spec_NN.md frontmatter; authors edit only the spec; PR CI materializes it before verify-inventory runs; a test covers a version bump that touches only spec_NN.md.
batch:: dev-process-friction-b5

## NN Item: dev-process-friction-d07-regen-must-commit
value:: M
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D7
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b5): `node scripts/regen.js --must-commit` snapshots every declared generator output, runs the normal pass, then restores all non-must-commit bytes and prints only the stale MUST_COMMIT paths; a failing pass restores everything and exits non-zero; `--check --must-commit` is refused. Verified on this checkout: exit 0, `regen: no stale must-commit artifacts`, hand-edited files untouched. Tests in scripts/lib/stale-must-commit.test.js; the stale-must-commit message points at the command. Original evidence: scripts/lib/stale-must-commit.js:53 tells agents "npm run regen && commit the regenerated files", which runs every generator and dirties lane-owned artifacts; the must-commit set lives in scripts/lib/artifact-lanes.js.
done_when:: node scripts/regen.js --must-commit regenerates only stale must-commit paths and prints them; the stale-must-commit message points to it; tested.
batch:: dev-process-friction-b5

## NN Item: dev-process-friction-d08-brief-check
value:: M
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D8
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b6): nn-dev-orchestrator's coordination contract checks each brief against origin/main (git log, git grep/show) before dispatch, and nn-dev-development's light-lane path checks the brief before the first write; a session that finds its work already landed reports the commit that landed it and closes without a tracker-only PR. Original evidence: Thread audit 2026-12-01: at least five sessions were dispatched for work already on main and produced tracker-only PRs (e.g. 75 min for 13 lines).
done_when:: nn-dev-orchestrator and nn-dev-development say: before dispatch, fetch and check the requested outcome against current main code and recent merges; a session that finds its work already landed reports and closes without a tracker-only PR.
batch:: dev-process-friction-b6

## NN Item: dev-process-friction-d09-ci-dead-code
value:: L
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
ref:: openspec/analysis/2026-12-01-dev-process-friction/consolidated-plan-and-verdict.md D9
evidence:: Shipped 2026-12-01 (batch dev-process-friction-b6): the refs/heads/session/ --fast expression and the dev push trigger are gone (verify.js runs the full gate on every trigger; dev is absent from origin), the merge_group trigger and its comment stay, scripts/console-views.mjs is in the ui-smoke diff filter, and regen-writeback.js names secrets.REGEN_PR_TOKEN; scripts/lib/regen-lane-wiring.test.js pins all four. Original evidence: ci.yml:110 passes --fast for refs/heads/session/ pushes but push only triggers on main and dev (ci.yml:8); dev no longer exists on origin; the ui-smoke filter (ci.yml:629) omits scripts/console-views.mjs; regen-writeback.js:109 still says GH_TOKEN comes from GITHUB_TOKEN.
done_when:: The --fast expression and the dev push trigger are removed, scripts/console-views.mjs is in the ui-smoke filter, the token comment is corrected; merge_group stays.
batch:: dev-process-friction-b6

# NN Batch
## NN Batch: b4e-okf-export
order:: 55
lane:: heavy
items:: okf-export-projector
risk:: M
state:: planned

## NN Batch: b5d-conntent-procedures
order:: 54
lane:: heavy
items:: coNNtent-procedures
risk:: M
state:: done


## NN Batch: b6-on-hold-blueprints
order:: 53
lane:: heavy
items:: blueprints-per-unit-pins, channel-drift-gate-shape, blueprint-mirror-freshness, blueprint-status-repair, component-html-single-source
risk:: H
state:: planned

## NN Batch: dev-process-friction-b1
order:: 56
lane:: heavy
items:: dev-process-friction-d01-release-guard
risk:: H
state:: done

## NN Batch: dev-process-friction-b2
order:: 57
lane:: light
items:: dev-process-friction-d02-regen-auto-merge
risk:: M
state:: done

## NN Batch: dev-process-friction-b3
order:: 58
lane:: light
items:: dev-process-friction-d03-light-lane-auto-merge, dev-process-friction-d05-skill-light-lane
risk:: M
state:: done

## NN Batch: dev-process-friction-b4
order:: 59
lane:: light
items:: dev-process-friction-d04-worktree-hydrate
risk:: M
state:: done

## NN Batch: dev-process-friction-b5
order:: 60
lane:: light
items:: dev-process-friction-d06-blueprint-json-generated, dev-process-friction-d07-regen-must-commit
risk:: M
state:: done

## NN Batch: dev-process-friction-b6
order:: 61
lane:: light
items:: dev-process-friction-d08-brief-check, dev-process-friction-d09-ci-dead-code
risk:: L
state:: done
