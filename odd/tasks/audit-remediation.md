# audit-remediation — close the open findings of the 16–19 Nov audit

Objective: land the findings of the two-day audit (`remove_model`, CI, session tooling,
console, coNNtent, docs) as one PR per area, in an order that keeps disjoint areas apart.
Branch: one session worktree per area. Delivery: one PR per area to `main`; merging is the
maintainer's call. Test runner: `node --test`, `npm run verify:fast`.

## Specs

- **S1 — Claims are trimmed, not fixed.** Delete `scripts/release-claim.mjs`, its test, and the
  `merge_group` step in `ci.yml`; keep `claim-check` as an optional pre-session tool and
  `claim-audit` as the advisory net.
- **S2 — The console size gate measures raw bytes.** `total` keeps measuring the rendered
  HTML on disk (never gzip). The gate additionally sees the **decompressed** model payload,
  because the page ships it deflate-raw + base64 and the browser inflates it.
- **S3 — A citation may target a model only if it is closed.** Out of scope here: decided and
  in flight in the `session/closed-model-citations` worktree (`CITATION_NOT_CLOSED`,
  `evidence_sha256` of a closed model, calculated data modelled as a closed run). This batch
  must not touch `nn-core/src/console/citations.ts`, the `changes` blueprint, or evidence
  validation.
- **S4 — The MCP tool surface keeps its names.** 24 tools stay 24; ambiguous descriptions are
  fixed instead (`validate_knowledge` vs `validate_blueprint`, and siblings).
- **S5 — coNNtent animation unification: T1 + T2 now, T3 later.** Validated `template::` /
  `beats::` Layer fields and the builder hook with a freshness hash and a per-mount derived
  composition id (closes #608). Moving template code into the domain library waits.
- **S6 — The console payload caps per-element history.** Last 12 hops per element, configurable
  like the size budget, with an explicit notice pointing at the lineage when it truncates.

## Tasks

| ID | Specs | Route | Status | Evidence |
|---|---|---|---|---|
| A1 | S1 | inline | complete | `ci-session-tooling`: `release-claim` deleted, `merge_group` step gone, doc/skill text aligned |
| A2 | — | inline | complete | same PR: `build:dist` in CI, full-history format check with `set -e`, `release-bump` on `main` |
| A3 | — | inline | complete | `session-tooling`: `neverCommitted` counts only commits, `sweep` uses the path git reports (#721), `claim-check` shares one loose JSON reader, skill/hook wording corrected. `skills status --json` dropped, see L2 |
| B1 | — | inline | verified, no change | `remove-model-hardening`: the row was a **dependency note**, never a spec — `215d9d8bc` wrote it as "waits for #730 → #731 → T5 to merge (all rewrite `apply-change.ts`)". That chain closed (#730/#731 merged 2026-11-19; T5 in #734, `dbba83bd9`), which is what "unblocked 2026-11-22" records. The hardening itself is write-policy slice T2b/T2c, shipped inside #730 (`def9e76b`, `565c3c4c`). Verified against current `main` in L8 |
| C1a | S2 | inline | complete | `console-cleanup`: the size gate also reads the model's **uncompressed** bytes, because the slot ships deflate-raw + base64 and the file size cannot see the inflation |
| C1b | S6 | inline | complete | Verified all seven against `origin/main` `33900d7c5`, and re-checked on the merged base `80585c5f7` (nothing under the seven changed between the two). **History cap + notice: already shipped** (`CONSOLE_HISTORY_LIMIT = 12`, `element-history.ts:258`; truncation `:305-311`; notice `ui-kit.js:3617-3637` pointing at the changes model) — but **untested**, so this PR pins the cap, the at-cap non-truncation, and the notice. **Changeset-aware freshness: verified done** (`export-console.mjs:889-899`). **One nn-model reader: verified done** (`decodeModelText`/`decodeModelSlot`, `nn-runtime.js:284-337`; `modelSlotText` throws rather than half-reading a compressed slot). **CSP hashes: verified done** (`console-views.mjs:774` `allowInlineScripts`, computed per export, pinned by `export-console.test.mjs:1783`). **Deep link: verified done** (`nn-runtime.js:5116-5169`, hash routing + `hashchange`). **Output name: verified done** (pinned by the runner test: `intake-sim_lucas_20261123T112806Z_changes_NN.md`). **Dead code: implemented** — `conceptMeta` and `openCitePayload` were declared and never referenced; removed (−17 lines). **"QA passed": out of scope** — it lives only in `iNNfo/specs/bluepriNNts/coNNtent/assets/console-view-conntent.js:869`, the T5 area this lane is told not to touch |
| D1 | — | complete | `conntent-avatar`: avatar resolutions keyed by exact `api_id` in `video-guard.mjs`. #657 is a different bug (`output_formats master`) and is untouched here |
| E1 | S5 | inline | deferred 2026-11-30 | coNNtent animation T1 + T2 (heavy: published spec change, needs a delta spec). Maintainer decision: defer; its sibling T3 already waits for a real episode. |
| F1 | S4 | verified, no change | Read all 24 tool definitions: each names its inputs and its mode. `list_knowledge` (documents/collection) vs `read_knowledge` (one document, slices) vs `query_units` (query DSL returning URIs); `resolve_sources` (citations → files) vs `resolve_effective` (cascade fold); `get_spec` (level 1) vs `get_blueprint`. None is ambiguous enough to justify a text change that would force a version bump and a bundle regen. |
| G1 | — | inline | done | Closed by #1086 (`757b799a6`): the `master.md` composer no longer leaves a fence open and the D8-D10 wording is named. Verified on `origin/main` |

Dropped from the audit after verification (evidence, not opinion):

- **`push-release-tags.test.mjs` can fail.** Removing `--atomic` keeps it green, but replacing
  the single push with a per-tag loop turns it red — and #725 *was* a loop. The test pins the
  regression it claims to pin.
- **`atomic-fs-tar.test.js` is not vacuous in CI.** `extractTarball` feeds the archive on stdin,
  and CI runs on Linux, where the `host:archive.tar.gz` fixture is used and the path-as-argument
  bug would fail. Only a Windows contributor's local run is weak, which is not where the gate is.

## Log

- **L1** (2026-11-19, user, verbatim): "Antes quiero terminar de tomar las decisiones para que,
  una vez se hayan tomado las decisiones, puedas avanzar hasta el final de forma autónoma en tu
  propio world tree".
- **D1** (claims): user answered `1a` — trim.
- **D2** (console size): user answered "No medimos gzip en vez de bytes crudos".
- **D3** (T5): decided in the T3 thread `9042ca58` ("adelante hasta el final con todo"); that
  worktree is live, so this batch stays out of its files.
- **D4** (MCP tools): user answered `a` — no consolidation, fix descriptions.
- **D5** (coNNtent animation): user answered `a` — T1 + T2 now, T3 later. History cap: 12 hops.
- **D6** (console history): user answered `a` — per-element cap with a notice.
- **L2** (A3 scope): `skills status --json` was dropped. `scripts/skills-manager.js` is a
  shipped CLI whose output is part of the install contract, and the flag would have been a
  new public surface for a convenience nobody asked for twice. It is noted here so it is not
  lost; adding it later is a small, isolated change with its own release bump.
- **L3** (A3 verification): each of the three fixes was proven by reverting it and watching
  its new test go red — `neverCommitted` (a rebase with main ahead), the reported worktree
  path, and the UTF-16 `--prs` reader. The first fixture was vacuous twice (a rebase onto the
  commit the branch already sat on writes no reflog entry, and a `reset --soft` to the same
  commit does the same), which is why the tests now assert their own precondition.
- **L4** (D1 correction): the audit's "avatar fix + #657" conflated two things. #657 is
  `coNNtent accepts an output_formats master it cannot deliver`, unrelated to resolutions, and
  the avatar bug has no issue of its own. Verified against the provider page: `resolution` for
  `pruna-ai/p-video/avatar` is 720p or 1080p, so the old `includes('pruna')` branch sent 480p
  and the run was rejected after the audio had already been paid for.
- **L5** (D1 design): the profile table lives in `lib/video-guard.mjs`, not in
  `avatar-jobs.mjs`, because `no-phantom-providers.test.mjs` treats model ids as data and
  rejects them anywhere else in engine code. p-video/avatar lists 720p only, on purpose: the
  `avatar_resolution` select is 480p/720p/768p, so 1080p is unreachable from a model and
  advertising it would offer a value the schema refuses.
- **L6** (format gate, follow-up to #735): the format check only started running when
  #735 removed the swallow, and the repo is not prettier-formatted, so any PR that touches
  an old file was blamed for its debt. Generated artifacts (`catalog.json`,
  `**/*.generated.json`) are now in `.prettierignore`: `npm run regen` owns their bytes and
  `check:regen` fails when they differ from its output, so prettier would fight it. A
  hand-written file a PR touches is formatted in its own commit, and churn stays out of the
  fix. The repo-wide debt is still there; paying it is one `prettier --write` PR with no
  other change in it.
- **L7** (C1 split): C1 was eight items in the hottest area of the repo. It splits. C1a is
  the size-gate decision alone, because it is self-contained and testable. The history cap
  moves to C1b *with its notice*: shipping the cap alone would truncate what the Changes
  tab shows without saying so, which is the failure mode this repo keeps paying for. The
  other six cleanups join it, which also brings C1b back inside the 3–5 item rule.
- **L8** (B1, reconstruction, 2026-11-30): B1 never named an item, and that is the whole
  finding. `git show 215d9d8bc` — the commit that created this tracker — wrote the row as
  `blocked`, with the text "waits for #730 → #731 → T5 to merge (all rewrite
  `apply-change.ts`)". The `unblocked 2026-11-22` form is the same sentence with the
  blocker dropped: a dated dependency note, not a scope. The work it waited for is
  `write-policy.md` T2b ("Whole-model ops (`add_model` distributed, `remove_model`,
  `move_model`, `extract_instance`)") and T2c ("`append-only` is write-once"), both `done`
  and both landed inside #730 itself (`def9e76b`, `565c3c4c`), which is why the row
  references that PR. Verified on current `main`, not on the tracker's word:
  `writeOperationOf` maps `remove_model`/`extract_instance` to `remove` and
  `move_model` to `update` (`nn-core/src/schema/writePolicy.ts:117-135`); `apply-change.ts`
  gates `move_model`/`remove_model`/`extract_instance` through `writePolicyRejection` at
  `:2595-2617` and `add_model` at `:2110-2121`; `MODEL_CLOSED` runs at `:2576` **before**
  the removal branch at `:2637`, so a closed model cannot be removed either; the
  append-only/read-only cases are pinned by 12 tests in
  `nn-mcp/test/apply-change-write-policy.test.ts` (incl. "refuses removing an append-only
  instance and keeps its file", `:319`). All three commits are ancestors of `origin/main`.
  The one genuine residue is **coverage, not behaviour**: `close_model` is only ever tested
  against `add_element` (`:355-362`), never against `remove_model` or `move_model`, so the
  closed-model guard on whole-model ops is correct in code and unpinned by a test. That is a
  one-test follow-up in `apply-change-write-policy.test.ts`, deliberately **not** taken here:
  it is unrelated to B1's scope, it would drag an nn-mcp release bump for a regression test
  alone, and this lane had no installed `node_modules` to observe RED honestly. Recorded so
  it is not lost, per the L2 precedent.
- **L9** (C1b, 2026-11-30): every one of the seven was checked against `origin/main`
  `33900d7c5` before any edit, and **five were already done**. That is the repo's own pattern,
  and it is the reason the row said "pending" while the code said otherwise: the tracker
  recorded an intent, not a measurement. Two things kept this from being a no-op:
  - **The cap shipped without a test.** `CONSOLE_HISTORY_LIMIT = 12` and the
    `historyTotal` truncation exist in `element-history.ts`, and `ui-kit.js:3617-3637`
    renders "Showing the last N of M … the full lineage is in the changes model". Nothing
    exercised either: no test drove 30 hops through `attachChangesetHistory`, and no test
    asserted the notice. A cap is invisible to its own tests when they only ever see three
    hops. Both are pinned now, and the cap test was proven red by raising the limit to 100.
  - **Dead code was real.** A declaration-versus-reference pass over the file found exactly
    two unreferenced functions — `conceptMeta` (superseded by `conceptMetaOf`) and
    `openCitePayload` (superseded by direct `openSourceCitation` calls) — both removed.
  - **"QA passed" is not console work.** It appears only in
    `bluepriNNts/coNNtent/assets/console-view-conntent.js:869`, the T5 area this lane must
    not touch. Recorded here rather than silently dropped: it is a coNNtent item and needs
    the T5 thread, not this one.
  - A note on the *measurement* this row now carries: `historyTotal` is a **top-level**
    field on the modal data (`review.js:890` passes `historyTotal: el.historyTotal` beside
    `history`), not a property of `element`. The first draft of the UI test put it on
    `element` and the notice did not fire — the test was wrong, not the notice. Worth
    remembering, because the payload type and the modal's input type are not the same shape.
- L-queue (2026-12-05, queue unification): E1 is now issue #1302 (shared with conntent-animation-unify T3).
