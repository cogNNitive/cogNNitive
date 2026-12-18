# Refactor opportunities after the 2026-12-03 → 2026-12-18 merges

- **Verified against:** `origin/main` at `c10fa2b2ec76539866cbee071366ad3d5a699498` (2026-12-18)
- **Scope:** the 235 feature and fix PRs merged to `main` from 2026-12-03 to 2026-12-18, #1239 to #1690 (135 `chore(regen)` and dependabot PRs excluded). Their coherence was checked against three areas: the iNNfo specifications (`iNNfo/specs/`), the core runtime (nn-core, nn-mcp, console, `scripts/`) and code distribution (release lanes, skills-manager, bundles, the published `docs/` tree, bluepriNNt packaging).
- **Method:** `nn-dev-reduce-technical-debt` for every compatibility-shaped item: each candidate is classed Debt, Tolerance, Detector or Feature, and each one names what changed since it was written. A candidate counts as dead only after its call sites are counted with `git grep -n ... HEAD` (never `rg -l`) and the remaining ones read.
- **Excluded on purpose:** items from `openspec/analysis/2026-11-12-improvement-analysis.md` that are closed (QW-H2, the legacy MCP parameter aliases, is gone from `server.ts`), and the discarded YAGNI options (latestAppliedAt shortcut, no-console-regen-per-apply, graded console history).
- **Read-only:** this report changes no code. Each item is a light-lane change unless it says heavy.

Ratings: **ease** easy / medium / hard · **value** high / medium / low · **effort** S (< ½ day) / M (≤ 2 days) / L.

---

## 1. Specs

### RF-01 — The `nature:` block is normative in code but absent from every iNNfo meta-spec

- **Files:** `iNNfo/packages/nn-core/src/schema/nature.ts`, `iNNfo/specs/bluepriNNts/{changes,procedures,runs,sources,artifacts,sidecar}/spec_NN.md`, `iNNfo/specs/iNNfo_V_0-*_NN.md`, `docs/documentation/content/reference/blueprints.md:47`
- **Evidence:** 6 of the 9 core bluepriNNts declare `nature:` (for example `runs/spec_NN.md:21` has `structure: members / ownership: authored / role: procedure-run`). nn-core validates the block and refuses bad values (`NATURE_ROLE_STRUCTURE_MISMATCH`, `NATURE_UNKNOWN_*`). `grep -c nature` returns 0 for every `iNNfo_V_0-5-0` … `iNNfo_V_0-11-0` meta-spec and for `defiNNition_V_0-1-0_NN.md`. The only description is the docs page added by #1453. `role` was added by #1437 in this window.
- **Why it exists today:** `nature` began as an engine-side declaration (declarative-blueprint-nature, change A), and #1437/#1453 grew it without a meta-spec version.
- **Proposal:** publish the `nature` grammar (structure, ownership, role and the mismatch rule) in the next meta-spec (`iNNfo_V_0-12-0`), repin the core bluepriNNts' `parent_spec` to it, and point the docs page at the meta-spec section instead of being the definition.
- **Ratings:** ease medium · value high · effort M
- **Risk:** heavy lane (it publishes a spec URL). Published specs are write-once, so this needs a new version, not an edit. Repinning bumps every core bluepriNNt version and moves `catalog.json` through `chore/regen`.

### RF-02 — The published package-structure spec describes the removed samples and remote resolution

- **Files:** `docs/innfo/template-package-spec.md` (served at `cognnitive.com/innfo/`), referenced from `skills/nn-skills-lifecycle/SKILL.md`
- **Evidence:** lines 9–14 and 28 tell authors that a package carries `samples/`. #1370 ("generate builds a package with no samples") and #1393 ("retire the repository sample pipeline") removed that. §4 "Multi-Tier Resolution Order" (lines 99–110) still documents the global cache, the `~/.agents/skills/*/specs/bluepriNNts` tier, remote downloads into `.staging-<pid>` directories and write-once hydration. #1357 ("domain resolution reads only the domaiNN") removed the download and the cache from resolution. Its examples (`business`, `projects`, `organization`) are bluepriNNts that were extracted from this repository.
- **Why it exists today:** the page was written for the on-demand distribution design (2026-10-20). The PRs that cut samples and remote resolution updated the skills but not this page.
- **Proposal:** rewrite §1 and §4 to match the current contract: flat `specs/bluepriNNts/<name>/`, no samples, domain-only resolution, `BLUEPRINT_NOT_HYDRATED` naming `hydrate_blueprint`, packages delivered by `skills-manager.js generate/publish`. Use the core bluepriNNts as examples. As an alternative, delete the page and link `docs/documentation/content/reference/blueprints.md`.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** it is a published page, but rewriting it is not a path move (`keep-published-paths-frozen.md` only forbids relocation).

### RF-03 — 21 shipped delta specs are still open under `openspec/changes/`

- **Files:** `openspec/changes/{accept-provenance-warnings, blueprint-publish, concept-extension, console-copy-identity, console-filter-engine, console-filter-links, console-run-requests, core-skills-procedure-runner, derived-artifacts-view, domain-alert-acknowledgements, domain-users, mcp-build-reload, package-generate-publish, package-procedures-listing, procedure-edge-guards-and-fills, procedure-templates, procedures-cmmn-alignment, procedures-derived-io, procedures-external-inputs, procedures-runs-rename, typed-procedure-call}/`
- **Evidence:** each one matches a merged PR in this window, for example #1431, #1395, #1397, #1538, #1621, #1624, #1440, #1674, #1552, #1509, #1646, #1539, #1370, #1618, #1585, #1488–#1496, #1466, #1541, #1546, #1554 and #1512. `nn-dev-development` §2 says: "Archive finished changes under `openspec/changes/archive/`".
- **Why it exists today:** the heavy-lane PRs added the delta, and nobody had to archive it to merge.
- **Proposal:** move all 21 into `openspec/changes/archive/2026-12-xx-<slug>/` and add them to `archive/INDEX.md`, in one docs PR. Then consider a `check:openspec` warning for a change whose slug matches a merged PR branch.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** none for runtime. `check-openspec-deltas` reads them, so run it after the move.

---

## 2. Core runtime

### RF-04 — Console schema resolution still falls back where the engine refuses

- **Files:** `iNNfo/packages/nn-core/src/console/schema-resolution.ts:125-146`, `iNNfo/packages/nn-core/src/schema/canonical-registry.ts`
- **Evidence:** after #1357 the engine reads only the domaiNN and throws `BLUEPRINT_NOT_HYDRATED`. `resolveOnce` in the console tries the domaiNN, then the installed store (`workspace: false`, lines 131–138), then `findCanonicalBlueprint` (line 144). The PR body of #1357 listed it as an open follow-up ("`schema-resolution.ts` still falls back to the canonical registry"), and it is still open.
- **Why it exists today:** console export from a repository checkout used the repo's packages before hydration existed. The fallback kept consoles rendering for unhydrated domaiNNs.
- **Proposal:** resolve the console schema exactly as the engine does. An unhydrated bluepriNNt becomes a domain alert that names `hydrate_blueprint`, instead of a schema the engine would never validate. Keep the installed-store step only for the `--packages-dir` repo-checkout export, if a test needs it, and name it as that.
- **Ratings:** ease medium · value high · effort M
- **Risk:** consoles of domaiNNs that rely on the fallback today stop showing that bluepriNNt's schema. That is the intended signal, but check the maintainer's real domaiNNs with `check_domain` first.

### RF-05 — Retired-view and rail residue in the console runtime

- **Files:** `iNNfo/specs/bluepriNNts/console/nn-runtime.js`, `nn-ui.css`, `needs-registry.json`, `artifact_shell.html:313`, `scripts/export-console.mjs:3184`, 13 nn-core console test fixtures
- **Evidence:** #1678 retired the Explorer, Knowledge, Structure, Files and Matrices top-level views, and #1628 retired `#nn-rail`. What remains:
  - `VIEW_GROUPS` keeps an `explorer` group with `KNOWLEDGE_SUBVIEWS = ['explorer','files','matrices']` (`nn-runtime.js:7670`, `:10473`), but no built-in tab with id `explorer` exists (the only built-in browse tab is `navigator`, `:10209`).
  - `STRUCTURE_VIEW_ID` has 7 branches (`:7528`, `:11053`, `:11191`, `:18759`, `:19045`, `:19452`), and `DOMAIN_SUBVIEWS` still lists `'structure'` (`:7666`).
  - `nn-ui.css` keeps 36 `#nn-rail …` rules and the `.nn-knowledge-subtabs` block (`:9014`).
  - `renderRail` is a no-op that is still exported on `nnConsole` (`:5394`, `:19583`), and the scoped-view code still removes a `#nn-rail` node that no shell renders (`:18592`).
  - The `concept-rail` need is marked "Deprecated no-op" in `needs-registry.json` but is still emitted by every export (`export-console.mjs:3184`) and seeded in 13 test fixtures.
  - The review-tab badge class is still `nn-rail-badge` (`:11291`).
  - 118 internal `explorer` identifiers remain (`mountUnifiedExplorer` and others).
- **Why it exists today:** both PRs ported behaviour first and left the old identifiers so the suites kept passing. The no-ops were kept "so legacy shells or external callers … never fail", but there is no external caller.
- **Proposal:** delete the dead `explorer` group, the `STRUCTURE_VIEW_ID` branches, the `structure` sub-view entry, the rail CSS, the rail remover, `renderRail` and the `concept-rail` need (registry, exporter, fixtures). Rename `nn-rail-badge` to `nn-tab-badge`. Rename `mountUnifiedExplorer` and its siblings to Navigator names in a separate mechanical commit. Leave the hash aliases to RF-15.
- **Ratings:** ease medium · value medium · effort M
- **Risk:** `nn-runtime.js` and `nn-ui.css` are hot files that must be changed one PR at a time, and the change regenerates the MUST_COMMIT `nn-console.bundle.js` and the testlab console. `console-size-budget` only gets smaller.

### RF-06 — The run "events" bridge outlived the state model

- **Files:** `scripts/export-console.mjs:1767`, `:2295-2320` (`eventsOfRunModel`), `iNNfo/specs/bluepriNNts/console/nn-procedure-core.js:207-285` (`modelOf`, `stateOf`, `isLegacyEventList`), `render-procedure-stepper.js:277-300` (`eventsOfRequests`, exported at `:8066`), `iNNfo/specs/bluepriNNts/runs/assets/console-sheet-{procedure-run,step-run}.js`
- **Evidence:**
  - The exporter turns each run's rows into a synthetic event list "so the widget keeps working". The core's `modelOf` then turns those events back into rows; its own comment reads "Kept for backwards compatibility with tests and older fixtures".
  - `projectRun` passes the raw drafts (`action`, not `kind`), so `project` always takes the `projectModel` path, and `run.model` is always present in an export.
  - `eventsOfRequests` has no caller outside its export line, and `stateOf` has none outside its own.
  - The two run sheets read `run.events` only to find an actor, and `eventsOfRunModel` stamps that actor as `'engine'` on the `started` event.
- **Why it exists today:** design §2.4 of the procedure runner kept the stepper's event contract while runs moved to a state model (#1554 hard cutover, #1560 status unification).
- **Proposal:** drop `events` from the payload and delete `eventsOfRunModel`, `modelOf`, `stateOf`, `eventsOfRequests` and the `isLegacyEventList` branch. The sheets read the actor from the run header row.
- **Ratings:** ease medium · value medium · effort M
- **Risk:** the console payload shape changes for runs. Only consoles regenerated after the change read it, and old consoles keep their embedded runtime. 13 test files use `step_started` events and need porting to rows.

### RF-07 — The retired-`executions/` detector is duplicated, has drifted, and names a repo-relative script

- **Files:** `iNNfo/packages/nn-mcp/src/tools/procedure-state.ts:178-210`, `skills/nn-preflight/scripts/domain-audit.js:207-220`, `iNNfo/packages/nn-core/src/procedure/run.ts:62`, `iNNfo/packages/nn-core/src/sync/declarations.ts:22`, `iNNfo/packages/nn-core/src/console/payload-builder.ts:434`, `skills/nn-sources/SKILL.md:537`
- **Evidence:** both detectors refuse a domaiNN that holds `executions/` or `specs/bluepriNNts/executions/`. Only the MCP one knows the spec-folder-only case ("delete the folder and run `hydrate_blueprint blueprint_name=runs`, no migration needed", which #1589/#1676 added). The preflight one always prescribes the new-domain import. The MCP and nn-core messages tell an installed user to run `node skills/nn-update/scripts/migrate-domain.js …`, a path that exists only in a repository checkout. The skills, `domain-audit.js` and `nn-update/SKILL.md` use `node ~/.agents/skills/nn-update/scripts/…`.
- **Why it exists today:** #1554 added the detector in two runtimes (the engine and the preflight skill). #1560 copied the message for five new `LEGACY_*` codes.
- **Proposal:** keep the Detector (it is how the product refuses the old layout), but use one message source. Put a `MIGRATE_DOMAIN_COMMAND` constant in nn-core using the installed path, and give the spec-folder-only refinement to both detectors (preflight can call the nn-core helper through its generated primitives mirror).
- **Ratings:** ease easy · value medium · effort S
- **Risk:** low. Only diagnostic text changes. Tests that assert the substring `delete specs/bluepriNNts/executions/` keep passing.

### RF-08 — The testlab fixture's hydrated `procedures` and `runs` lag canonical, and the lock disagrees with them

- **Files:** `test/fixtures/testlab/specs/bluepriNNts/{procedures,runs}/`, `test/fixtures/testlab/specs/bluepriNNts/.blueprint-lock.json`, `test/fixtures/testlab/domaiNN_console.html`
- **Evidence:**
  - The fixture's `procedures/blueprint.json` is `V_0-11-0` and its `runs/blueprint.json` is `V_0-10-0`, where canonical is `V_0-13-0` and `V_0-10-1`. Its `.blueprint-lock.json` records yet other versions (`procedures` `V_0-10-0`, `runs` `V_0-8-0` at `blueprints-v0.154.1`), so the copy was hand-edited rather than hydrated.
  - 5 of 7 asset files differ. `console-view-procedure.js` differs by about 300 diff lines (the Definition-table Blueprint column of #1654, the Graph/Tree tabs of #1650 and the runs-as-Navigator view of #1683).
  - `viewRootCandidates` (`scripts/console-views.mjs:92-97`) loads the domaiNN's own copy first. So the MUST_COMMIT testlab console, and the `ui-smoke` check that drives it, render the older Procedures view.
- **Why it exists today:** procedure PRs edited the canonical view and synced fixture copies by hand and only in part. Nothing compares the fixture copy with canonical. #1268 does that for the nn-core lifecycle fixtures, not for testlab.
- **Proposal:** re-hydrate testlab's `procedures` and `runs` from canonical (`hydrate_blueprint`), commit the lock, and add a test that fails when a testlab package digest differs from canonical at the same `blueprint_version`. The same idea as `lineage-audit --plan`'s `Content-stale:` line, applied to the fixture.
- **Ratings:** ease easy · value high · effort S
- **Risk:** the testlab console regenerates, so expect a large MUST_COMMIT diff. Do it in its own PR, after any open console PR lands (hot-file rule).

---

## 3. Distribution

### RF-09 — The preview manifest has been frozen since 2026-12-10, and no gate regenerates it

- **Files:** `docs/use/manifest-next.md` (staged to `docs/update/manifest-next.md`), `scripts/manifest/generate-manifest.js`, `scripts/lib/artifact-lanes.js:135`, `:303`, `scripts/regen.js:169-200`, `scripts/lib/freshness-guards.js`
- **Evidence:** `node scripts/manifest/generate-manifest.js --channel preview --out <tmp>` differs from the committed file on 66 lines:
  - it still lists the retired `executions` bluepriNNt (at `V_0-8-0`);
  - it lacks the `nn-navigation`, `nn-console` and `nn-procedures` skills and the `users` bluepriNNt;
  - its versions are stale: procedures `V_0-9-0` against `V_0-13-0`, console assets `0.89.0` against `0.118.0`, nn-mcp `0.97.0` against `0.118.0`.

  `artifact-lanes.js` declares the file and a `manifest` generator. But `regen.js` only runs `FRESHNESS_GUARDS` plus the three docs generators, and `generate-manifest` is in neither list. Its `verify` step was retired on 2026-10-01 (`0f0a1b321`), and `verify-offline.test.js:44` asserts it stays out. The last commit to touch the file is #1451 (2026-12-10).
- **Why it exists today:** the preview channel predates the derived-versions release model. When verify went offline, the generator lost its only caller.
- **Proposal:** either add `generate-manifest --channel preview` (with `--check`) to the regen pass so `chore/regen` keeps it current, or stop publishing a preview manifest and delete both copies. QW-A8 of the 2026-11-12 analysis already proposed dropping the second copy. The first option is a few lines in `freshness-guards.js`.
- **Ratings:** ease easy · value high · effort S
- **Risk:** an agent bootstrapping from `cognnitive.com/use` on the preview channel installs a stale skill set today. Check what the stable manifest (assembled by `release.yml`) serves before deciding to delete.

### RF-10 — Hand-synced bluepriNNt version overrides in `manifest/source.yaml`

- **Files:** `manifest/source.yaml` (`changes` `version: "V_0-19-1"`, `procedures` `version: "V_0-13-0"`), `scripts/manifest/generate-manifest.test.js:420-435`, `scripts/manifest/lib/entry-version.js`
- **Evidence:** since `aa49813f5` (2026-11-23) `readBlueprintVersion` reads `blueprint_version` first. The other seven bluepriNNts have no override and resolve correctly. The two overrides survive, and a test only checks that they equal `blueprint_version`. Each procedures bump now needs a hand commit (`1706f5709 chore(manifest): sync procedures blueprint version override to V_0-13-0`), and #1512 bumped it again.
- **Why it exists today:** before `aa49813f5` the reader fell back to the shared `spec_version`, so the overrides were the only correct value (`2c7df4c79`).
- **Proposal:** delete both `version:` lines and the pinning test.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** check that `scripts/release/assemble-manifest.js` (the stable channel) resolves through the same `readEntryVersion` fallback before deleting. Run its test.

### RF-11 — `serve-console.mjs` and its test are byte-identical copies with no parity guard

- **Files:** `scripts/serve-console.mjs` = `skills/nn-navigation/scripts/serve-console.mjs`, `scripts/serve-console.test.mjs` = `skills/nn-navigation/scripts/serve-console.test.mjs`
- **Evidence:** a blob-hash scan of `scripts/` and `skills/` finds exactly these two pairs. `nn-navigation/SKILL.md:253` describes the root copy as "byte-identical … so a repo checkout can run it", and no test or generator keeps them identical. Both suites run under shape-based test discovery. The copy was made by `988b87db6` (2026-12-14) and both were patched together once (`3d7c9f6ba`).
- **Why it exists today:** #1581 shipped the server under `scripts/`. A follow-up moved it into the skill so installed users get it, and kept the original.
- **Proposal:** delete the `scripts/` copy and its test, and run `node skills/nn-navigation/scripts/serve-console.mjs` from a checkout. If a root path must stay, make it a one-line re-export.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** the testlab and dev docs that name `scripts/serve-console.mjs` need their path updated (`git grep serve-console`).

### RF-13 — skills-manager keeps two compatibility readers

- **Files:** `scripts/lib/cli-args.js:28`, `scripts/lib/cli-usage.js:60`, `scripts/skills-manager.test.js` (9 uses); `scripts/lib/blueprint-publish.js:115-131`, `:612`
- **Evidence:**
  - `--templates-dir` is still accepted as an alias for `--blueprints-dir`, from the template-to-bluepriNNt rename. A test asserts that it "must remain an accepted alias".
  - `priorIndex(..., { tolerateLegacySlug: true })` accepts a `versions.json` whose `name` is the lowercase slug. #1461 (2026-12-10) fixed `name` to keep the bluepriNNt's mixed case, so only indexes written before that carry the slug.
- **Why it exists today:** both protected installs and package folders written by older tooling.
- **Proposal:** delete the alias and port the 9 tests to `--blueprints-dir`. Re-generate the maintainer's own package folders once (`skills-manager.js generate`), then delete `tolerateLegacySlug`.
- **Ratings:** ease easy · value low · effort S
- **Risk:** the maintainer is the only consumer (`no-backwards-compat-clean-code`). Check `_bluepriNNts` for `versions.json` files with a lowercase `name` before removing the second one.

### RF-14 — `plan-auto-tags` carries an override for a commit every release has passed

- **Files:** `scripts/release/plan-auto-tags.js:229-245` (`HISTORICAL_SUBJECT_OVERRIDES`), `scripts/release/plan-auto-tags.test.js:716-735`
- **Evidence:** the only entry is `438af672c…` (#1432, the `wip:` subject merged by #1427). `git merge-base --is-ancestor` shows it is behind the latest tag of every key (`blueprints-v0.175.0`, `nn-console-v0.117.0`, `skills-v6.6.2`, `nn-mcp-v0.117.0`). The plan only reads `<key>-v<latest>..HEAD` (`:313`), so the override can never apply again.
- **Why it exists today:** `main` cannot be rewritten, and the plan had to get past that one commit once.
- **Proposal:** empty the table and remove the SHA-specific test. Keep the mechanism (an empty frozen map) only if the maintainer wants the escape hatch documented. Otherwise delete `effectiveCommits` too.
- **Ratings:** ease easy · value low · effort S
- **Risk:** none.

---

## 4. Compat removal

### RF-15 — Legacy Navigator hash aliases

- **Class:** Debt (sole user; nothing emits these hashes any more)
- **Files:** `iNNfo/specs/bluepriNNts/console/nn-runtime.js:104-121` (`isKnownViewTabId`), `:7517-7525` (`RESERVED_VIEW_IDS`), `:8479-8486`, `:9884`, `:11217`; `skills/nn-navigation/SKILL.md:233`
- **Evidence:** #1678 states "Legacy `#explorer`, `#structure`, `#files`, `#matrices` and `#unified-explorer` hashes still open the Navigator". No console, skill or MCP tool emits them now: `nn-navigation` hands out `#navigator&…` and canonical `#<model>@<slug>` addresses.
- **Why it exists today:** so deep links handed out before 2026-12-17 keep landing on the Navigator.
- **Proposal:** delete the five aliases from the router and `isKnownViewTabId`. Keep the ids in `RESERVED_VIEW_IDS` only if a custom view claiming `explorer` would confuse anyone (otherwise drop them too), and remove the line from `nn-navigation/SKILL.md`.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** an old link opens the console home instead of the Navigator. It does not fail. Ship it together with RF-05 to touch the hot file once.

### RF-16 — Canonical registry aliases map retired pins to current content

- **Class:** Debt
- **Files:** `iNNfo/packages/nn-core/src/schema/canonical-registry.ts` (MUST_COMMIT, generated by `scripts/generate-canonical-registry.mjs`), the alias tables at `:53-340`
- **Evidence:**
  - The `procedures` entry resolves `procedures_v_0-1-0`, `procedures_v_0-2-0`, `specs/templates/procedures/…` and `raw.githubusercontent.com/cognnitive/cognnitive/main/…` (the pre-rename repository) to its `V_0-13-0` content. So a document pinned to `V_0-2-0` would silently get a `V_0-13-0` schema. `sources`, `artifacts`, `sidecar`, `innfo` and `defiNNition` carry the same kind of list.
  - After #1357 the engine never resolves a `parent_spec` through the registry. The remaining callers are scaffolding (`scaffold/domain.ts`), the `changes` version (`propose-changeset.ts:74`, `payload-builder.ts:603`), the `CONCEPT_DRIFT_WARNING` cross-match (`validate.ts:694-699`), the browser entry, and the console fallback in RF-04.
- **Why it exists today:** offline resilience for the network resolver (header comment: "Offline Fallback Table") and old pins from before the repository and folder renames.
- **Proposal:** limit each entry's aliases to its name and its current distribution URL. Drop every version-pinned alias, `specs/templates/…` path and old-repo URL in the generator. A versioned pin must never resolve to another version's content.
- **Ratings:** ease medium · value medium · effort M
- **Risk:** follow the header rule: prove that no fixture or real domaiNN resolves through an alias first (`git grep` the aliases in `test/`, nn-core fixtures and `_bluepriNNts`). Under domain-only resolution a domaiNN's own copy wins anyway. Fix RF-04 first, so the console stops depending on the registry.

### RF-17 — Resolver tier for bluepriNNts bundled inside installed skills

- **Class:** Debt
- **Files:** `iNNfo/packages/nn-core/src/resolver.ts:139-200` (`listBlueprints`, Tier 3) and `:522-524`, `:685-740` (`resolveBlueprintPackage`, Tier 4)
- **Evidence:** `git ls-files 'skills/*/bluepriNNts/*'` returns 0, and no installed skill on the maintainer's machine has a `bluepriNNts/` folder (`ls -d ~/.agents/skills/*/bluepriNNts` is empty). Embedded skills now travel the other way: a bluepriNNt package carries `skills/<name>/`, which installs into `~/.agents/skills/`.
- **Why it exists today:** early distribution shipped bluepriNNts inside skills (`ccff8b069`, "relocate blueprint package resolver").
- **Proposal:** delete the skills-directory tier from both functions and the `skillsDir` / `INNFO_SKILLS_DIR` options. Keep the global store tier, which hydration uses.
- **Ratings:** ease easy · value medium · effort S
- **Risk:** an externally published bluepriNNt skill that still nests `bluepriNNts/` would stop resolving at hydration. None is known; check the coNNtent package layout first.

### RF-18 — One-shot in-place rewrites in `migrate-domain.js`

- **Class:** Debt once the maintainer's domaiNNs are migrated (a Tolerance with an expiry until then)
- **Files:** `skills/nn-update/scripts/migrate-domain.js` (`--procedure-calls`, `--procedure-branches`, `--procedure-steps`, plus the `--workspace-dir` alias at `:377`, `:428`), `skills/nn-update/SKILL.md:137-165`
- **Evidence:** the three rewrites landed with #1512 (2026-12-12), #1585 (2026-12-14) and #1554 (2026-12-14). Each one rewrites a shape that a Detector already refuses (`CONDITION_REMOVED`, `LEGACY_WORK_STEP`, call-by-file). The skill's own description says "There is no in-place migration of an old domain", and its recipe for anything older is `--import-as-source`.
- **Why it exists today:** to carry the maintainer's own domaiNNs across three breaking procedure changes in one week.
- **Proposal:** run `lineage-audit --plan` on every domaiNN in `_bluepriNNts`. When none reports the old shapes, delete the three flags, their code and tests, and the three SKILL sections. Keep `--freeze-slugs`, which serves the live `UNFROZEN_MODEL` diagnostic, and `--import-as-source`.
- **Ratings:** ease medium · value medium · effort M
- **Risk:** a domaiNN migrated after the deletion has only the new-domain recipe left, which is the documented policy.

---

## 5. Cleanup after cuts

### RF-12 — Dead remote-hydration, auth and freshness code after domain-only resolution

- **Class:** Debt
- **Files:** `iNNfo/packages/nn-core/src/changeset/engine/resolver-node.ts` (784 lines), `iNNfo/packages/nn-mcp/src/tools/resolver-node.spec.ts` (1104 lines), `iNNfo/packages/nn-core/src/changeset/engine/validate.ts:865-890`, `:1068-1080`, `iNNfo/packages/nn-core/src/validator/knowledge.ts:38-75`, `:202-250`, `iNNfo/packages/nn-core/src/changeset/engine/spec.ts:370-395`
- **Evidence:**
  - Outside `resolver-node.ts` and its own spec, `git grep -n` finds zero callers for `hydrateBlueprintPackageAtomically`, `fetchBlueprintPackageFromRemote`, `saveSpecOnce`, `freshnessVerdict`, `writeStagedTree`, `IncompletePackageTreeError`, `resolveAuthToken`, `BlueprintAuthError`, `redactToken`, `canonicalSpecFilename` and the private `download`. That includes `COGNNITIVE_TOKEN` and `~/.agents/credentials.json`, which only these functions read.
  - None of these names is exported from `src/public.ts`.
  - `resolveParentChainNode` creates `freshness = new Map()` (`:610`) and never fills it (no probe since #1357, `:678`). So `TEMPLATE_CACHE_STALE` in `validate.ts:1068` can no longer fire, and the `remoteContent` / `fetchRemoteBlueprint` options of `validateKnowledge` have no caller.
  - `TemplatePackagePayload.samples` and `writeStagedTree(…, 'samples', …)` are left over from #1370/#1393.
  - #1357 listed most of these as "Dead code left in `resolver-node.ts`" follow-ups.
- **Why it exists today:** network hydration, the temp cache and the freshness probe were Resolver B's job before #1357 made resolution domain-only. Hydration now copies from the installed store and skills-manager delivers packages.
- **Proposal:** delete the functions above, the auth helpers, the `freshness` plumbing (`ResolvedCache.freshness`, `ResolverOptionsWithFreshness`, `checkFreshness`, `cacheDir` where only the old cache used it), the `TEMPLATE_CACHE_STALE` emitters, and the remote branches of `validator/knowledge.ts`. Delete the matching spec blocks (`saveSpecOnce`, `Freshness check`, `fetchBlueprintPackageFromRemote`, `Temp-dir cache default`, `bearer auth`). Keep `defaultCacheDir`, which the changeset index still uses (`changeset-index.ts:74`).
- **Ratings:** ease medium · value high · effort M
- **Risk:** the path guards in `saveSpecOnce` were security fixes (S9 in `code-audit-2026-11-28.md`). They go with the dead function, but confirm the live writers (`hydrate_blueprint`, `packageCopyFilter`) keep their own guards. Run the nn-core public-API check: it must stay unchanged. The nn-mcp and nn-core-api bundles shrink when `chore/regen` rebuilds them.

### RF-19 — 31 frozen tracker files under `odd/tasks/` and `odd/designs/`

- **Class:** Debt
- **Files:** `odd/tasks/*.md` (29), `odd/designs/*.md` (2); `.agents/skills/nn-dev-orchestrator/SKILL.md:137-138`, `:489`
- **Evidence:** the newest was last touched on 2026-12-07 (`concept-extension.md`) and the oldest on 2026-11-09. `nn-dev-development` §3 makes GitHub Issues "the single pending queue", and #1400 removed the ODD tracker references from tooling. No script reads `odd/tasks`. Only the orchestrator skill mentions it, as "check only when verifying an old reference".
- **Why it exists today:** the files were the queue before the GitHub-Issues migration and were left as history.
- **Proposal:** delete both folders (git keeps the history) and the two orchestrator-skill references. If one row is still genuinely open, file it as an issue first.
- **Ratings:** ease easy · value low · effort S
- **Risk:** none. Agents stop finding stale rows that read as live work (`code-audit-2026-11-28.md` T3 already misled an orchestrator, per its skill at `:489`).

### RF-20 — An orphaned published sample domaiNN

- **Class:** Debt
- **Files:** `docs/innfo/samples/lifecycle-ghostbusters/**` (11 files), `scripts/check-spec-version.mjs:318`
- **Evidence:** no page, skill, manifest or test links it. `git grep lifecycle-ghostbusters` finds nothing outside the folder, and the only reference to `docs/innfo/samples/` is a skip rule. Its model pins the `business` bluepriNNt, which was extracted from this repository, and it uses a `workspace/` folder name. #1393 kept it only because it "describes the post-retirement state", which it does not.
- **Why it exists today:** it was the lifecycle demo of the shipped-sample-workspace work (2026-10).
- **Proposal:** delete the folder and the skip rule.
- **Ratings:** ease easy · value low · effort S
- **Risk:** it is a public URL under `docs/`. Deleting a page is not a path relocation, but it is still the maintainer's call.

### RF-21 — Sample-era comments that now describe nothing

- **Class:** Debt (comments only)
- **Files:** `iNNfo/packages/nn-core/src/naming/contract.ts:377`, `iNNfo/packages/nn-core/src/resolver.ts:529`, `iNNfo/packages/nn-core/src/changeset/engine/resolver-node.ts:219-227`
- **Evidence:** `contract.ts:377` says "A sample is never a model of the domaiNN that carries it", but #1415 deleted the `isSamplePath` guard that the comment introduced. `resolver.ts:529` promises that "`samples/` discovery keeps working". The `samples/` entries in the skip lists (`PACKAGE_NON_VERSION_DIRS`, `spec.ts:553`, `blueprint-catalog.mjs:51`) stay: #1415 kept package-member exclusion on purpose.
- **Proposal:** delete or rewrite the stale comments. Fold the `resolver-node.ts` part into RF-12.
- **Ratings:** ease easy · value low · effort S
- **Risk:** none.

---

## 6. Keep, and why

These items look like compatibility code and must stay. They are listed so the next audit does not argue them again.

| Item | Class | Why it stays |
|---|---|---|
| `LEGACY_EXECUTIONS_DOMAIN`, `LEGACY_WORK_STEP`, `LEGACY_RUN_STATE` and the other `LEGACY_*` field codes (`procedure/run.ts`, `procedure-state.ts`, `check-workspace.ts:725-745`) | Detector | They refuse the shapes #1554/#1560 removed and name the repair. Without them, an old domaiNN would parse as zero steps. Only their messages need RF-07. |
| `SPECIALIZES_REMOVED` (`schema/metaschema.ts:271-290`) | Detector | `specializes:` is removed in `iNNfo_V_0-11-0`. A bluepriNNt that declares it must fail loudly, and stay allowed on older pins. |
| Retired catalog paths in `check-workspace.ts:727-732` (`artifacts_NN.md`, `sources_NN.md`) | Detector | It scans retired documents for retired fields. A domaiNN may still hold an `artifacts_NN.md` as an ordinary model (`discoverModels.ts:46`). |
| `type:: model` → `knowledge` normalisation with `FIELD_TYPE_MODEL_DEPRECATED` (`validator/content.ts:369-395`, `types/parser.ts:48-58`) | Tolerance | The published, write-once `iNNfo_V_0-7-0_NN.md` allows `type:: model`, and extracted bluepriNNts in other repositories pin it. It has a test (`type-model-deprecation.test.ts`), a diagnostic and a vocabulary entry. |
| FORMAT-era frontmatter normalisers (`parser/yaml.ts:74-97`, `:167-180`: `parent:`, `specification_version`, `_FORMAT` suffixes, matrix `params`/`widget`) | Tolerance, one tax missing | 19 published specs and docs still use `parent:`. It is missing a diagnostic code: a cheap follow-up is a warning when a normaliser fires, so a future audit can measure use. |
| Legacy `#slug` source references (`sourceRef.ts:161`) | Tolerance | Published write-once specs carry them. |
| `isExcludedPackageMember` and the lock's `samples/` exclusion (`resolver-node.ts:240-268`, `blueprint-lock.ts:162`, `:276`) | Feature | #1415 kept them on purpose: they define what an installable package carries. They are not a filter against old samples. |
| `nn-core-api.cjs` + `.d.ts` + `.sha256` (2.3 MB, committed) and their CDN publication (`scripts/release/nn-core-api-cdn.js`) | Feature | It is the versioned vendor surface for bluepriNNts that embed the engine, and `check-nn-core-public-api.mjs` guards it. It is deliberate, like the SHA-pinned CDN bundles. |
| Loading a document without `blueprint_version` with a warning (#1265), and the compat contract that keeps unrecognised data valid (#1348) | Feature | This is current behaviour on the public entrypoint and is documented in the upgrade contract shown in the console. It is not expired compatibility. |
| `iNNfo/specs/{business-model,metrics,organization,projects}_V_0-3-0_NN.md` and every `iNNfo_V_0-*` meta-spec | Published | They are write-once published specs under a frozen path, and extracted bluepriNNts pin them. |
| `HISTORICAL_SUBJECT_OVERRIDES` *as a mechanism* | Feature (optional) | Only its single entry is dead (RF-14). Keeping an empty table is a defensible escape hatch. |
| The MCP restart notice (#1529) next to hot build reload (#1539) | Feature | #1539 rewrote the notice for clients that cannot reload. Both paths are live. |

---

## 7. Prioritised top 10 (quick wins first)

| # | Item | Ease | Value | Effort | Why now |
|---|---|---|---|---|---|
| 1 | RF-09 Regenerate (or retire) the preview manifest | easy | high | S | A published bootstrap file lists a retired bluepriNNt and misses three skills. |
| 2 | RF-08 Re-hydrate the testlab `procedures`/`runs` copies and add a digest-parity test | easy | high | S | The UI smoke check exercises a Procedures view two minors old. |
| 3 | RF-07 One migration-command constant and one executions detector | easy | medium | S | User-facing remediation names a path that does not exist on an installed machine. |
| 4 | RF-10 Drop the two `source.yaml` version overrides | easy | medium | S | Removes a manual sync step from every procedures and changes bump. |
| 5 | RF-11 Delete the duplicate `serve-console.mjs` | easy | medium | S | Two copies and two suites, and no parity guard. |
| 6 | RF-03 Archive the 21 shipped delta specs | easy | medium | S | `openspec/changes/` should list only open work. |
| 7 | RF-02 Rewrite the published package-structure spec | easy | medium | S | It teaches samples and network resolution, both removed. |
| 8 | RF-12 Delete the dead remote hydration, auth and freshness code | medium | high | M | About 400 source lines and 700 test lines with no caller. It is the open #1357 follow-up. |
| 9 | RF-04 Make console schema resolution domain-only | medium | high | M | The console must not show a schema the engine refuses. It also unblocks RF-16. |
| 10 | RF-01 Specify `nature:` in `iNNfo_V_0-12-0` | medium | high | M | Six core bluepriNNts depend on a grammar no meta-spec defines. Heavy lane. |

**Next tier:** RF-05 + RF-15 (one console PR because of the hot files), RF-06, RF-16 (after RF-04), RF-17, RF-18 (after the domaiNN audit), then the low-value deletions RF-13, RF-14, RF-19, RF-20 and RF-21.

**Item count by category:** specs 3 (RF-01–03) · core 5 (RF-04–08) · distribution 5 (RF-09–11, RF-13, RF-14) · compat-removal 4 (RF-15–18) · cleanup-after-cuts 4 (RF-12, RF-19–21). Total: 21.
