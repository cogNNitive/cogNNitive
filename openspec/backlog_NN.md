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

<!-- Review: openspec/analysis/2026-12-13-backlog-review.md -->

## NN Idea: Procedure and Artifact `caption` and `code` to make procedure and artifact runs readable - a Mustache `caption` (same engine as template rendering) over run context (run id, procedure short_name and code, caller procedure code and step, slots), default the short_name, open question whether to freeze it in the run header at start or derive it at read time; plus a mandatory 2-5 character uppercase `code` (unique per package, a cross-package clash is a warning, about 40 shipped procedures to migrate); touches the procedures and runs specs and the console
captured:: 2026-12-19

## NN Idea: Shareable console deep links - extend the existing hash router, preserve old links and history, and restore catalog, procedure definition, run, step, native filters, view-specific filters and selections through the same behavior as manual navigation; use existing hierarchical knowledge IDs and fixed slugs, never new stable IDs; encode URL components safely and validate actual definition/run addressing; keep the design simple and separate from Procedure Runner redesign; retain offline file:// support while explaining that links do not transfer the console, data or local drafts and identical results require matching state; update domain skills to include valid deep links when referencing a console view or element, without inventing links; investigate consolidating existing console and knowledge query mechanisms only if all functionality and semantics remain compatible; verify special characters, missing targets, back/forward, no actions on navigation and existing routes; query documentation currently incorrectly says concept-scoped queries are unsupported
captured:: 2026-12-06

## NN Idea: Make preflight findings visible without globally blocking unrelated work, while preserving operation-specific safety checks
captured:: 2026-12-06

## NN Idea: Investigate actual simultaneous PR overlap and distinguish harmless shared paths from coordination risks
captured:: 2026-12-06

## NN Idea: Investigate regeneration churn and dependency-aware checks while preserving generated artifact integrity
captured:: 2026-12-06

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

## NN Idea: Conversation transcript close keeps the start time - YYYY-MM-DD_HHmmss_<slug>.md instead of YYYY-MM-DD_<slug>.md, (the 3-title prompt was dropped separately: closing now titles the conversation itself, no prompt)
captured:: 2026-12-04
refines:: finalizeConversationSession rebuilds the name from a fresh date prefix (skills/nn-sources/scripts/lib/conversations.js:292), discarding the start time held in YYYY-MM-DD_HHmmss.md. Two sessions about the same topic on the same day therefore resolve to the same name and the second fs.renameSync may overwrite the first depending on the platform. Reproduce collision behavior before deciding the fix. Keeping the timestamp yields YYYY-MM-DD_HHmmss_<slug>.md. The separate title prompt simplification needs its own assessment.

<!-- coNNtent animation unification is tracked by cogNNitive#1302; the coNNtent domaiNN owns authoring and cogNNitive_blueprints distributes the package. Deferred until a real episode needs it. -->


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

## NN Item: docs-section-names-describe-jobs-not-artifacts
value:: M
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08 in docs/documentation/_sidebar.md:5-45 and docs/documentation/documentation_NN.md:28-58. The five sections are named after what the folders contain (Tutorials, How-To Guides, Architecture and Concepts, Reference, Agent Skills), not after what the reader is trying to accomplish. The emoji prefixes on section titles are visual decoration that carries no information. Three specific defects in the same surface: (1) Architecture and Concepts and Reference are file-type names, not reader jobs; (2) the Agent Skills section mixes canonical skill pages with a concept page (content/skills/interaction-flows.md at _sidebar.md:37 sits under Architecture and Concepts) so the section boundary is not a boundary; (3) the sidebar has no per-entry description while the model already carries one for every page (documentation_NN.md:93, 104, 115 and following carry a one-line summary after the fields), so the reader sees a bare title and has to open the page to learn what it is about. The whole rename is a data change in the model plus a regeneration; no page content moves.
done_when:: Every section title names a reader job in plain language (not a file type, not an emoji-led label), every sidebar entry shows its one-line description from the model, and interaction-flows.md sits in the section that matches its content. Regenerating from documentation_NN.md alone produces the new sidebar; no hand-edited _sidebar.md.

## NN Item: docs-landing-page-carries-the-mental-model
value:: H
effort:: M
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08. docs/documentation/README.md:1-10 is ten lines: a title, a greeting, three bullet points about Docsify and zero-build, and a closing line telling the reader to pick something from the sidebar. It does not say what cogNNitive IS, what a domaiNN is, or how the parts fit. The mental model exists already but one click away and only as a Mermaid diagram inside content/concepts/ecosystem.md:19-50, and the reading order exists only implicitly in section_order. docs/index.html is a product landing page, not a docs entry point, so neither surface tells a new reader where to begin. A reader arriving at the documentation root has no sentence answering what am I looking at and no sentence answering what should I read first.
done_when:: docs/documentation/README.md opens with three to five sentences of system mental model (who consumes the knowledge, who owns the format logic, where the files live), then a task-oriented map of the sections with one line each, then an explicit start here paragraph naming the single page a first-time reader should open. An architecture diagram ships in a committed assets file (no SVG exists today under docs/: only favicon.svg and logo.svg) and is embedded from there, not hand-drawn per page. The page states which branch or version the guides follow.

## NN Item: docs-caveat-blocks-in-place-for-experimental-features
value:: M
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08. The convention partially exists: content/reference/apps.md:3-5 carries a WARNING block that names exactly what can change (file layout, app.json, the console API) and what is missing (only the browser runtime runs). That is the right shape and it is the exception, not the rule. Two gaps. (1) The warning is at the top of the page but the per-capability limits are scattered mid-page with no anchor a reader can jump to. (2) Other incomplete surfaces carry no block at all: the native Skill tool does not resolve the six nn-dev-* skills under .agents/skills/, which is documented in the repo AGENTS.md for maintainers and nowhere in the user documentation; the same is true of the .claude/skills/ pointer stubs and of the Apps runtime split. A reader who hits one of these has no way to learn it from the docs.
done_when:: A written convention (one paragraph, in the docs contributor notes or in the page itself) says: every experimental or partial surface opens with a WARNING block naming what can change and what is missing, and every capability the page describes but does not fully deliver gets a limitation sentence in place, in the same declarative voice as the rest of the page. apps.md, the skill resolution limitation and the Apps runtime split are the first three applications. No page says experimental without the block becoming the first thing under the title.

## NN Item: docs-llms-index-regenerated-from-the-model
value:: M
effort:: M
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08. scripts/generate-docsify-suite.mjs:236-251 builds llms.txt from parseNNModel, and the generator reads a description field (line 245, page.fields.description) that documentation_NN.md never defines: a grep for description:: across the model returns zero matches, so the generator emits a bare title list with no descriptions. The generated docs/documentation/llms.txt:6-48 proves it: 43 flat links with no grouping and no descriptions. The task-oriented grouping exists in the model as sections (NN Section elements, documented at documentation_NN.md:28-58) but buildLlmsTxt ignores the sections argument it receives. The other llms.txt (docs/llms.txt:1-16) is a bootstrap instruction file, not a documentation map, so neither machine-readable index actually answers where is the page about X for an agent. Side effect: the description sentences written for human readers currently appear only in ai-index.yaml as an untitled block, never in the file agents read first.
done_when:: llms.txt groups pages by their model section in section_order, prints the one-line description each page already carries, and keeps no flat unordered link list. The model gains an explicit description field per page (populated from the summaries already present) so the generator reads a named field instead of an absent one. A test pins the generated shape, and the generator exits non-zero when a page lacks a description.

## NN Item: docs-version-line-pins-what-the-guides-follow
value:: L
effort:: S
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08. The documentation has no statement of which release or branch it describes. The nav carries only Website, GitHub and Bootstrap (docs/documentation/_navbar.md:1-3) and the landing page (README.md:1-10) says nothing about version. A reader cannot tell whether a flag they do not see was removed, renamed, or never existed. The ecosystem does carry a version surface (manifest bootstrap pins skills, bluepriNNts, mcp and console at 40-character commits, per AGENTS.md) but that surface is never rendered into the documentation. Effect on support load: every this flag does not exist report costs a round trip that a one-sentence line on the docs index would prevent.
done_when:: The docs index states in one sentence which release the guides describe (or that they follow main and may be ahead of the latest release), and names where to find the changelog for a specific version. The sentence is generated from the same pin source the bootstrap manifest uses, or is explicitly marked hand-maintained in the same place.

## NN Item: docs-twins-and-tone-conventions-are-encoded-not-implied
value:: L
effort:: M
risk:: L
status:: open
lane:: light
verdict:: current
evidence:: Verified 2026-12-08. Good habits already exist in the corpus but only as recurring style, never as a named rule: the tutorial pages carry How you check it worked beats (content/tutorials/first-domain.md:23, 58, 74) and a closing Under the hood escape hatch (:94), the docs use declarative present tense with no simply, just or easy padding, and every page has a Markdown source that a Docsify site could serve verbatim. None of it is stated as a convention, so a new page has no way to know it should carry them. The machine-readable twin also exists only by accident: the site serves raw Markdown because Docsify fetches them, but nothing documents that a raw page URL is a supported surface for an agent, so an agent cannot rely on it. docs/documentation/master.md exists as the single-file export and is the closest thing to a declared machine surface.
done_when:: A short contributor note encodes the three conventions that are already de facto (the check beat per tutorial step, the Under the hood closing escape hatch, the declarative second-person tone with the banned filler words) and states the machine-readable contract: which URL shape serves raw Markdown and that master.md is the single-file dump. At least one page outside the tutorials is brought to the convention so the rule is demonstrated, not only written.

# NN Item

Triaged work, verified against the code, not against a title. Every `verdict:: current` item names
its citation; `obsolete` names what shipped or where it went. Items marked `shipped` and `retired`
are kept only because their evidence is still useful for a later audit; they are not a to-do list.

## NN Item: rename-address-destruction
value:: H
effort:: S
risk:: H
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Verified 2026-12-04 at 659904f1d. iNNfo/packages/nn-core/src/references.ts:9-20 returns the bare display name for any value whose slugify matches, and slugify drops the leading @, so an address @warhammer-40k is treated as a bare name and destroyed. iNNfo/packages/nn-core/src/mutate.ts:2258-2264 delegates reference fields there and :2282-2288 assigns the bare name to relationships[].target. The post-apply validator then rejects the changeset with ADDRESS_MALFORMED and appliedCount 0, so renaming a referenced element is impossible. iNNfo/packages/nn-core/tests/rename-propagation.test.ts:103-125 asserts the current behaviour, encoding the bug.
done_when:: A type:: reference or knowledge field holding an address survives rename_element unchanged; qualified and bare forms keep their display-name rewrite; relationships[].target addresses survive; the changeset applies with appliedCount > 0; the test suite pins the address contract and the archive case is red when the fix is reverted.
note:: Shipped in PR #1251 (merge 19f1e8a1f): references.ts parses addresses explicitly and a reference field holding @old-slug or model@slug survives rename_element unchanged, because the slug is immutable across renames.
ref:: cogNNitive-web#31

## NN Item: skew-counts-terminal-models
value:: H
effort:: S
risk:: H
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Verified 2026-12-04 at 659904f1d. iNNfo/packages/nn-core/src/domain/skew.ts:60-126 groups models by parent_spec name and never reads status, so delivered and archived models still count toward BLUEPRINT_VERSION_SKEW. A domain that keeps delivered work under an older pin can never satisfy the one-version-per-blueprint invariant, which makes the diagnostic permanently red and teaches everyone to ignore it. The same file derives the version from parent_spec.name while produce refuses by blueprint_version.
done_when:: A domain with one live model on the installed version and one delivered model on an older version reports no skew; two live models on different versions still report and name only the live ones; a blueprint whose models are all archived reports nothing; the status filter is removed by a test that turns red.
note:: Shipped in PR #1257 (merge 5e260fe41), corrected in PR #1262 (merge bccec7e81). domain/skew.ts excludes terminal models by reading the bluepriNNt own transitions:: declaration; #1262 fixed the fixture and comment that wrongly claimed delivered was terminal.
ref:: cogNNitive-web#38

## NN Item: catalog-provider-merge-erases-credentials
value:: H
effort:: S
risk:: M
status:: retired
lane:: light
verdict:: obsolete
evidence:: Verified 2026-12-04. iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/catalog.mjs:329 in the coNNtent domaiNN merges providers shallowly, providers: { ...reference.providers, ...(overlay?.providers || {}) }, so an overlay Provider that omits env_key deletes the reference one and no credential resolves. The engine is coNNtent code, but the merge contract may also be shared by nn-core catalog handling; this item tracks only the nn-core half, if one exists.
done_when:: Either the merge is proven coNNtent-only (then this item moves to the coNNtent handoff and is retired here), or the shared merge normalises Providers field by field and names the offending provider slug and file.
note:: Retired by batch b3 in PR #1271. The shallow provider merge is coNNtent-only: mergeCatalogs, providerCredentialKeys and assertCredentialResolvable exist nowhere in cogNNitive and nn-core models no Providers. Carried into _bluepriNNts/coNNtent_NN/handoff/handoff_2026-12-04_coNNtent-issues.md.
ref:: cogNNitive-web#35

## NN Item: lineage-audit-ignores-blueprint-version
value:: M
effort:: S
status:: retired
lane:: light
verdict:: obsolete
evidence:: Shipped 2026-12-04 in PR #1269 (batch b2). skills/nn-preflight/scripts/lineage-audit.js now reads blueprint_version into the classifier third argument: installed comes from the model pin, published from the catalog adopted version. classifyAgainstCatalog already accepted that provenance; nothing supplied it. Test pins the case: a model pinned behind the catalog is no longer current.
ref:: cogNNitive-web#34

## NN Item: regen-install-races-back-to-back-merges
value:: M
effort:: S
status:: retired
lane:: light
verdict:: obsolete
evidence:: Shipped 2026-12-04 in PR #1269 (batch b2). .github/workflows/ci.yml declares a regen concurrency group (cancel-in-progress false, because a cancelled regen never writes pending and auto-tag would then wait forever). scripts/lib/regen-lane-wiring.test.js pins both; removing the block fails the test.
ref:: #1171

## NN Item: reserved-heading-test-is-inert
value:: M
effort:: S
status:: retired
lane:: light
verdict:: obsolete
evidence:: Shipped 2026-12-04 in PR #1269 (batch b2). The test now drives analyzeConceptDrift directly, which is where the exemption lives, using a heading the parser surfaces as an element-free concept, plus a control that renames it to an unknown concept and asserts it IS reported. Deleting the exemption at validate.ts:618 now fails with elements.Markers reported.
ref:: #1216(b)

## NN Item: package-manifest-dependencies
value:: M
effort:: M
risk:: M
status:: shipped
lane:: heavy
verdict:: obsolete
evidence:: Shipped 2026-12-04 in PR #1272 (59c1db881, batch b7). iNNfo/packages/nn-core/src/validator/packageManifest.ts:81 declares dependencies?: readonly PackageDependency[], validated at :146-160 with the V_x-y-z, ^V_x-y-z and ~V_x-y-z range grammar, and only when present so an older four-field manifest stays valid. scripts/lib/blueprint-dependencies.js turns a declaration plus the lock into a plan without fetching, installing or writing, and scripts/lib/skills-commands.js:2053 runs planDependencyInstall over it. This row read open and current until 2026-12-08 while its batch was already done, which is the drift this repair closes.
done_when:: Satisfied.
note:: One half is not claimed here: business_NN no longer lives in this repo, so nothing here can install its sub-blueprints by digest. If a workspace package still ships copies, that is an install-time observation against this contract, not a failure of it.
ref:: #1216(c)

## NN Item: simulation-baseline-unverified
value:: L
effort:: S
risk:: L
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Verified 2026-12-05 at 3ed5fcbf2 on a clean session worktree built from origin/main. node test/simulation/run-all.mjs reports 49 passed, 0 failed, 8 observed; the seven failures named on 2026-12-04 are gone. Test 07-shipped-workspace now passes, and the S01 query-string and delete-outside-app scenarios pass too.
done_when:: Satisfied.
note:: Shipped in ee0573c7d ("test(simulation): clear the two scenarios that still fail on main (#1216)"), reachable from origin/main. The remaining S01 failures were fixed by the same wave (49bc84d66 emits elements caught in a parent cycle instead of dropping them) plus the earlier hermetic work. Kept for history only.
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
evidence:: Rechecked 2026-12-19 against origin/main 491e23d57 (git grep and Read only; no release was run). Two of the four done_when clauses look shipped. (1) scripts/blueprint-catalog.mjs:133-158 (makeReleaseTagResolver) resolves each catalog entry's release_tag as the newest blueprints-v* tag whose git tree for that entry's directory equals HEAD's, so the generated catalog already pins per unit. (2) scripts/guard-template-immutability.js:340-346 fails a modified blueprint with no strictly increasing blueprint_version, and scripts/verify.js:833-838 runs it as the template-immutability step; it runs in the verify job, not in the spec-integrity job, so the clause below names the wrong job. Still open or unverified: scripts/release/blueprint-versions.js:249-262 (stampCatalog, called from run-release.js:93) still writes the one batch tag into every entry's release_tag at publish time, which overrides the per-unit resolution for the published catalog; the manifest pin side (one pin per unit instead of the shared blueprints ref_key in manifest/source.yaml) and the versions.json clause were not examined; plan-auto-tags was not run. coNNtent is distributed independently, so it cannot validate a core bluepriNNt release.
done_when:: A release that changes one core bluepriNNt moves only that unit's manifest pin and catalog release_tag while unchanged core units keep theirs (the generated catalog already does; the publish stamp and the manifest pin do not, as verified 2026-12-19); versions.json for an unchanged unit still names the release that last changed it; node scripts/release/plan-auto-tags.js still plans one blueprints-v* tag for that commit. Already shipped, no work left: a PR that edits a blueprint directory without bumping its blueprint_version fails (the template-immutability step of verify).
batch:: b6-on-hold-blueprints

## NN Item: channel-drift-gate-shape
value:: M
effort:: S
risk:: M
status:: open
lane:: heavy
verdict:: unverifiable
evidence:: Decision 2B on #1705 (2026-12-19): stop publishing the preview manifest. Re-checked at origin/main 491e23d57: docs/use/manifest-next.md has not changed since f2e8ad01d (2026-12-10) and every entry in it carries ref "main", so scripts/release/channel-drift.js (run by the spec-integrity job, ci.yml:315, on DEFAULT_MANIFEST = docs/use/manifest-next.md, channel-drift.js:29) passes vacuously: there is no released pin for it to compare. Once #1705 removes the preview manifest, the gate's target disappears. Whether a per-entry pin gate is still wanted for the stable manifest was not decided; that follows the outcome of blueprints-per-unit-pins. The 2026-12-04 observation that channel-drift.js hardcodes the five key names was not re-read on 2026-12-19.
done_when:: Superseded by #1705 unless the decision changes. If a per-entry pin gate is still wanted after blueprints-per-unit-pins, it fails on a deliberately moved pin in a fixture, one per failure kind (an entry pinned to a tag that is not the release that last changed that unit, a tag whose tree does not carry the entry bytes, a released entry with no commit), and CI runs it blocking.
ref:: #1705
batch:: b6-on-hold-blueprints

## NN Item: blueprint-status-repair
value:: M
effort:: S
risk:: M
status:: shipped
lane:: light
verdict:: obsolete
evidence:: Verified 2026-12-05 at 88a8d6f3a. scripts/lib/skills-commands.js:1247-1261 listed only blueprints under "Diff previews for outdated items"; an outdated skill printed a diff with no next step, and an outdated console asset or MCP server was collected (1145, 1122) and never listed at all. The transcript now prints one repair line per outdated unit for all four kinds. scripts/lib/skills-commands.test.js pins it: status on a fixture whose skill, console asset and MCP server all sit at an older commit, asserting a repair line after each. Reverting the loop turns the test red.
done_when:: Satisfied.
note:: Shipped in the b6a batch. The item lived under lane heavy while its own scope was diagnostic output only; it was extracted from b6 and done light.
batch:: b6a-status-repair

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
evidence:: Rechecked 2026-12-13: the published iNNfo/specs/bluepriNNts/executions/spec_NN.md defines Step Request actions as start, wait, complete and fail; iNNfo/packages/nn-mcp/src/tools/procedure-pending.ts exposes the queue. iNNfo/specs/bluepriNNts/console/render-procedure-stepper.js renders select and multiselect slots, but whether a request can ask an interactive question end to end remains unverified.
done_when:: step-request gains one request kind whose payload declares flat options, the console stepper renders it as a control instead of text, an agent can answer it over MCP, and the choice is recorded as that run request outcome.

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
state:: done
note:: Closed 2026-12-04. rename-address-destruction shipped in PR #1251; skew-counts-terminal-models in PR #1257, corrected in PR #1262 because the fixture and comment claimed delivered was terminal when the blueprint declares it can reopen.

## NN Batch: b2-tracker-honesty
order:: 63
lane:: light
items:: lineage-audit-ignores-blueprint-version, reserved-heading-test-is-inert, regen-install-races-back-to-back-merges
state:: done
note:: Closed 2026-12-04. Three defects whose common thread was a check that reported success without checking: an update that said current, a test that stayed green when its behaviour was deleted, a job that regenerated against an install it did not make. Shipped in PR #1269.
## NN Batch: b3-coNNtent-boundary
order:: 64
lane:: light
items:: catalog-provider-merge-erases-credentials
risk:: M
state:: done
note:: Decision batch, not a fix batch: determine whether the shallow provider merge is nn-core code that ships here or coNNtent code that already moved. If it moved, retire the item and drop the note into the coNNtent handoff. If it ships here, fix the merge.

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
items:: blueprints-per-unit-pins, channel-drift-gate-shape
risk:: H
state:: planned
note:: Trimmed 2026-12-05 again: blueprint-status-repair left for its own batch b6a, because it was diagnostic output with no release-shape risk and nothing here justified making it wait behind two high-risk items. What remains is one atomic release-shape change plus the gate that enforces it. Still one isolated batch, still run in series. Updated 2026-12-19: channel-drift-gate-shape is superseded by decision 2B on #1705 (stop publishing the preview manifest), so its scope here is #1705 only and the gate is no longer part of this release-shape work; blueprints-per-unit-pins is partly shipped (see its evidence) and its remaining scope is the publish-time catalog stamp and the manifest pin.

## NN Batch: b7-package-dependencies
order:: 65
lane:: heavy
items:: package-manifest-dependencies
risk:: M
state:: done
note:: Closed 2026-12-04 in PR #1272 (59c1db881): the manifest validates declared dependencies with the V_x-y-z, ^V_x-y-z and ~V_x-y-z range grammar, and scripts/lib/blueprint-dependencies.js turns a declaration plus a lock into a plan the installer executes.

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
state:: done
note:: Closed 2026-12-05 without a code change: the batch asked for one honest run on a clean origin/main install, and that run is green (49 passed, 0 failed, 8 observed). The failing scenarios it named were cleared by ee0573c7d and 49bc84d66 before the batch could be scheduled.

## NN Batch: b6a-status-repair
order:: 68
lane:: light
items:: blueprint-status-repair
risk:: M
state:: done
note:: Closed 2026-12-05. Extracted from b6 because the diagnostic gap was real and cheap while b6 stays blocked behind two high-risk release-shape items. Every outdated row now names its repair command, pinned by a test that goes red when the loop is removed.

## NN Batch: b10-docs-reader-jobs
order:: 69
lane:: light
items:: docs-section-names-describe-jobs-not-artifacts, docs-landing-page-carries-the-mental-model, docs-caveat-blocks-in-place-for-experimental-features, docs-llms-index-regenerated-from-the-model, docs-version-line-pins-what-the-guides-follow, docs-twins-and-tone-conventions-are-encoded-not-implied
risk:: L
state:: planned
note:: The six docs items captured 2026-12-08 were the only open items with no batch, so nothing could pick them. They share one surface (docs/documentation plus the generator that builds it from documentation_NN.md) and one risk level, and two of them edit the same model fields: docs-llms-index needs an explicit per-page description while docs-section-names needs that description rendered in the sidebar. Landing them together turns one model edit and one regeneration into two. Start with docs-section-names, because it introduces the field the llms index then reads. Nothing here repairs a defect; it is reader experience, so it yields to every heavy item.

## NN Batch: b11-openspec-hygiene
order:: 70
lane:: light
items::
risk:: L
state:: done
note:: Closed 2026-12-19 (issue #1700, archived by PR #1762). The batch used to list an item openspec-change-folder-retention that never existed in this document (the 2026-12-18 backlog-state report found only the batch line); the dangling reference was removed rather than invented as an item, because the work it described was the archive move below. The 21 shipped change deltas were verified against origin/main (merged PR or the named code) and moved with git mv to openspec/changes/archive/2026-12-19-<slug>/, listed in archive/INDEX.md; none failed verification, so none stayed behind. generate and publish are archived as two changes: they are separate folders (package-generate-publish, blueprint-publish) with separate requirements, and each maps to its own code path (cmdGenerate and cmdPublish). The batch touched no runtime code.

## NN Batch: b12-reproduce-defects
order:: 71
lane:: light
items::
risk:: L
state:: done
note:: Closed 2026-12-19. Reproduction batch for the deep-link defects, no code change of its own. #1638 does not reproduce: the &step= parameter works. The reading that it was not honoured came from the CURRENT badge (.ptv-cur-mark, render-procedure-stepper.js) staying on model.seq by design, which marks the run's current step, not the step the link opened. #1639 is covered by the tests and docs added in #1769. The work that followed is recorded in b13.

## NN Batch: b13-deep-link-export
order:: 72
lane:: light
items::
risk:: L
state:: done
note:: Closed 2026-12-19. #1638 and #1639 via PR #1769 (a test that proves the navigator-run-step link on the real run sheet, plus the contract docs); #1689 via PR #1770 (the console export folds each run with the live revisions of its inputs, so a stale external input shows). Issue #1639 was still open when this was written; closing it is a tracker action outside this document.

## NN Batch: b14-engine-debt
order:: 73
lane:: light
items::
risk:: M
state:: planned
note:: Stage 1 done, stage 2 pending. #1706 is done in PR #1768 (dead remote hydration and auth code) and PR #1771 (dead template freshness plumbing). #1708 stage 1 is done in PR #1767 (nn-core stops resolving bluepriNNts bundled inside installed skills). Stage 2 of #1708 is pending: remove skillsDir and INNFO_SKILLS_DIR together with their roughly 130 callers, to start after #1726 lands. The caller count is an estimate carried from the issue discussion and was not re-counted here.

## NN Batch: b15-tooling-cleanup
order:: 74
lane:: light
items::
risk:: L
state:: planned
note:: Not started. Tooling cleanup with no items listed yet; scope it with an audit before briefing, per the nn-dev-backlog skill.

## NN Batch: b16-preflight-update-contract
order:: 75
lane:: light
items::
risk:: L
state:: done
note:: Closed 2026-12-19 in PR #1764: #1713 (nn-preflight reported a missing include as a cyclic include) and #1722 (the nn-update SKILL contract narrowed to what the CLI enforces). Remaining check, not done: #1713 still has to be verified on a real domaiNN with nn-dev-domain-verify. The #1722 issue was still open when this was written.


# NN Item

## NN Item: blueprint-catalog-endpoint-consistency
value:: L
effort:: S
risk:: L
status:: open
lane:: light
verdict:: unverifiable
evidence:: Triaged 2026-12-05 from #1321 on a domaiNN update report. Verified against the live endpoints, the installed manager and the profile index, and the report overstates all three halves. LATENT: the two distribution endpoints serve byte-identical content today, `https://cognnitive.com/innfo/blueprints/catalog.json` and the raw GitHub path, both stamped `blueprints-v0.129.4` with the same 8 core blueprints and the same adopted versions, zero diff; divergence is a future risk of the publish ordering, not a current defect. LATENT: the installed skills-manager.js reads the catalog shipped beside it (`DEFAULT_CATALOG_PATH`) before any URL, and the profile index `~/.agents/bluepriNNts/catalog.json` reads `blueprints-v0.129.4`, written 2026-12-05 20:42, so the '44 releases of drift' in the issue body is one machine's history, not the current state. MECHANICAL only: the in-repo copy `iNNfo/specs/bluepriNNts/catalog.json` reads `blueprints-v0.129.3` while both endpoints read `0.129.4`, which is the one-release regen lag the release wave absorbs after a merge, never a hand fix. The issue's third finding (14 ghost entries for blueprints that moved to standalone packages) is already gone: the published catalog lists only the 8 core units.
done_when:: Deferred, not scheduled. Open work again only when a catalog consumer reports a wrong classification it can attribute to the index it read, or when the two endpoints are observed to disagree on a release. Neither holds as of 2026-12-05.
ref:: cogNNitive-web#56
