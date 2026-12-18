# Plan: console regeneration scaling (#1715)

- **Goal:** the domain console export stops baking history and citation content, and an apply stops waiting for it.
- **Architecture:** the export keeps nn-core's element/change matching but emits only positions into the embedded ledger; the browser expands them once at decode. Citations become path/anchor/existence, located without reading the file. `apply` hands the regeneration to the existing background refresh worker.
- **Tech stack:** nn-core (TS, vitest), `scripts/export-console.mjs` (node:test), console browser sources under `iNNfo/specs/bluepriNNts/console/` (jsdom/happy-dom tests in `test/`), nn-mcp (TS, vitest).
- **Spec:** `openspec/changes/console-regen-scaling/specs/` (`console-summary-payload`, `console-regeneration`). Issue #1715.

## Global constraints

- `changeRefs` is `Array<[number, number]>`: `[index of the changeset in the payload's `changes` array, index of the change inside that changeset's `changes` array]`, deduplicated, one entry per change (a `set_fields` is one entry whatever its field count).
- The payload `changes` array is sorted ONCE, newest first: `compareCodeUnits(String(b.path), String(a.path))` (the comparator now at `scripts/export-console.mjs:4033`). Refs index that sorted array.
- Ledger limit: `CHANGES_EMBED_MAX_BYTES = 20 * 1024 * 1024` only. `CHANGES_EMBED_MAX_COUNT`, `--no-changes` and `writeConsole({ changes })` are deleted.
- The export reads NO source file content: no `readFileSync` of a cited file on any console path (element citations, change `evidence`, the `changes` collection elements).
- Background refresh result fields: `console_regenerating: true` | `console_warning: <string>` (same names `withRunConsole` uses).
- Derived artifacts: run `node scripts/regen.js --must-commit` and commit only what it lists. **Never commit `nn-mcp.bundle.js` or `catalog.json`.** Format touched files with Prettier.

## Review focus

1. A change whose target names an element by `name` (not slug) in a model reached through an alias key (title/id) — refs must still land.
2. A field-scoped history view (`data.fieldName`) must include a whole `set_fields` entry when that field is among its fields.
3. Two models with an element of the same slug: no cross-model refs.
4. A `move_source`d citation keeps `movedFrom` and existence at the new path without reading content.
5. A synchronous regeneration while the background worker is mid-export must not leave the older export on disk last.
6. Tests with `INNFO_CONSOLE_REFRESH=off` that asserted an apply's `console` outcome.

## File map

| File | Responsibility | Task |
|---|---|---|
| `iNNfo/packages/nn-core/src/console/element-history.ts` | `attachChangeRefs` replaces `attachChangesetHistory`/`historyItem`/`CONSOLE_HISTORY_LIMIT` | 1 |
| `iNNfo/packages/nn-core/src/console/payload-builder.ts` (:267-330, :555-575) | accept a prebuilt `changeLog`; call `attachChangeRefs`; no evidence resolution | 1 |
| `scripts/export-console.mjs` (:3100-3110, :3204, :3277-3290, :3352-3360, :3615-3690, :3805-3820, :4030-4036) | sort ledger once, build the log once, pass it; Change elements without content | 1, 2, 3 |
| `iNNfo/specs/bluepriNNts/console/nn-runtime.js` (:1121 `parseSlots`, :6549-6551) | expand `changeRefs` into `element.history` at decode; drop `historyTotal` | 1 |
| `iNNfo/specs/bluepriNNts/console/ui-kit.js` (:2865-2900 `ChangeHistory`, :3838-3910 modal history) | extract `ledgerEntryOf(cs, c)`; field filter for `set_fields`; delete truncation note; omitted note | 1, 3 |
| `iNNfo/specs/bluepriNNts/console/review.js` (:956-1046) | drop `historyTotal` passthrough | 1 |
| `iNNfo/packages/nn-core/src/console/citations.ts`, `fs-source-resolver.ts` | `locateCitation` + `createFsSourceLocator` (existence only) | 2 |
| console citation dialog (`nn-runtime.js` ~:15040-15070) | link + copy-prompt instead of excerpt | 2 |
| `iNNfo/packages/nn-mcp/src/tools/console-refresh.ts` | request without a run; failure warning helper | 4 |
| `iNNfo/packages/nn-core/src/changeset/engine/console-regeneration.ts` (:94-109, :202-260, :296-335) | `applyWithConsole` via injected `requestRefresh`; apply next steps | 4 |
| `iNNfo/packages/nn-mcp/src/server.ts` (:1462, :1513), `tools/import-console.ts` (:709), `changeset/engine/propose-changeset.ts` (:1271) | wire background apply; warnings on sync results | 4 |

## Task 1: History by reference

**Interfaces.** Produces `attachChangeRefs(elements: RefBearingElement[], changesets: ChangesetRecord[], log: ChangeLog, modelFilter?): void` (sets `el.changeRefs`); `BuildConsolePayloadOptions.changeLog?: ChangeLog`; browser `nnUI.ledgerEntryOf(cs, c)` returning the entry `ChangeHistory` builds today (change fields plus `author`, `reviewer`, `origin`, `run`, `status`, `timestamp`, `resolution` folded from the changeset).

1. **Test (nn-core, `element-history.spec.ts`)** `attachChangeRefs gives a set_fields change one ref`: one changeset holding a 14-field `set_fields` on `M@el` → `el.changeRefs` deep-equals `[[0, 0]]`; the element has no `history`/`historyTotal`. Run → fails (no export). Implement with a `Map<lowercased element part, LoggedChange[]>` built once from `log.all`, keys from `[slug, id, name]`, the existing `modelFilter` semantics, `LoggedChange.changeset` mapped to its index in `changesets`, `LoggedChange.index` as the change index (assert in the test that it equals the position in `ChangesetRecord.changes`). Delete `attachChangesetHistory`, `historyItem`, `CONSOLE_HISTORY_LIMIT`, `ElementHistoryItem.evidenceCitation`. Pass → commit.
2. **Test** `attachChangeRefs keeps model boundaries`: two models each with slug `shared`, one change per model, plus a change addressed by element `name` through a title alias → each element refs only its own change. Red → green → commit.
3. **Test (`payload-builder.spec.ts`)** `buildConsolePayload uses the changeLog it is given`: pass a `changeLog` built from a changeset list that differs from `changesets` only in the change it holds → the element's refs follow the given log, proving no second build. **Test (`test/console-export.test.mjs`)** `the export embeds refs into the sorted ledger, not history`: a 3-model domain → no payload element has `history`/`historyTotal`, and every ref `[i, j]` names `changes[i].changes[j]` whose target is that element. Red → implement (sort `payloadChangesets` once at creation, build the log once, pass `changeLog`, reuse the same log at :3281/:3818 and the sorted array at :4033) → green → commit.
4. **Test (browser, new `test/console-history-refs.test.mjs`)** `decode expands changeRefs into whole-change history`: a payload with refs → after `parseSlots`/boot the element's modal history renders one sheet for the `set_fields` with its fields; a field-scoped view of `url` includes it. Red → implement in `parseSlots` (or the first consumer after it) using `ledgerEntryOf`, refactor `ChangeHistory` to use it, add the `set_fields` field filter, delete the truncation note and `historyTotal` passthroughs. Green → `node scripts/build-console-bundle.mjs`, `regen.js --must-commit` → commit.

## Task 2: Citations without content

**Interfaces.** Produces `createFsSourceLocator(rootDir, { moves }): SourceLocator` returning `{ exists: boolean; movedTo?: string }` using `existsSync` only, and `locateCitation(raw, field, locator, basePath): ResolvedCitation` returning `{ path, href?, anchor, exists, field, origin: 'document', movedFrom?, error? }` (`MALFORMED`, `DANGLING_FILE` only). `resolveCitation`/`createFsSourceResolver` stay untouched for apply/propose/validate/`resolve_sources`.

1. **Test (`citations.spec.ts`)** `locateCitation never reads the file`: a locator stub that throws if asked for content; a row citation into an existing CSV → `{ exists: true, anchor }`, no `excerpt`/`sha256`/`version`; a missing file → `DANGLING_FILE`; a moved path → `movedFrom`. Red → implement → green → commit.
2. **Test (`test/console-export.test.mjs`)** `the export reads no cited source`: a domain whose element citation field and change `evidence` cite a CSV; wrap `fs.readFileSync` (or inject a counting locator) and assert the CSV path is never read and no citation carries `excerpt`. Red → switch `payload-builder.ts:492` and the Change elements at `export-console.mjs:3664` to `locateCitation` with one locator per export → green → commit.
3. **Test (browser)** `a citation offers a copy-prompt instead of an excerpt`: opening a citation dialog shows the path and anchor and a copy action whose text names the path, the anchor and the change id or element, and suggests `resolve_sources`; no excerpt block. Red → implement (reuse the clipboard helper behind `nn-copy-changes-prompt`) → green → bundle, `regen.js --must-commit` → commit.

## Task 3: Byte-only limit, no manual opt-out

1. **Test (`export-console.test.mjs`)** `embeds a ledger of 20,000 small changes` (replace the 5000/5001 count tests) → no `changesOmitted`. And `omits a ledger over 20 MB`: seed three changes whose `notes` total over 20 MB → `changesOmitted`, banner present. Red → delete `CHANGES_EMBED_MAX_COUNT` and its condition → green → commit.
2. **Test** `--no-changes is an unknown option`: CLI exits non-zero naming `--no-changes`, no file written; `writeConsole({ changes: false })` no longer omits. Red → delete the flag from `CLI_FLAGS` (:378), parsing (:458), default (:418), `runMain` (:4733) and `opts.changes` (:3107); delete the two old `--no-changes` tests and move the CSP-banner test onto the 20 MB seed → green → commit.
3. **Test (browser)** `an omitted ledger explains itself in the element modal`: with `meta.changesOmitted` the history panel says the domaiNN holds too much history for the console and offers a copy-prompt naming the element's qualified id. Red → implement in the modal history panel → green → bundle, `regen.js --must-commit` → commit.

## Task 4: Apply regenerates in the background

**Interfaces.** `requestConsoleRefresh(root, covers?: { run: string; seq: number }, opts)` (covers optional); `refreshFailureWarning(root): string | undefined` (the recorded failure when `done.json` says `failed` and the console file is older than that failure's `at`); `RegenerateOptions.requestRefresh?: (root: string) => { regenerating: boolean; warning?: string }`.

1. **Test (`console-refresh.spec.ts`)** `a request without a run is recorded and debounced with run requests`: two run-less requests and one run request inside the window → one export, `done.json` token = latest. Red → implement → green → commit.
2. **Test (`console-regeneration.spec.ts`)** `applyWithConsole asks for a refresh and does not await the writer`: an injected writer that never resolves and an injected `requestRefresh` → the apply resolves with `console_regenerating: true`, no `console` key, manifest sync still awaited, `next_steps` says the console is being regenerated; an unschedulable request → `console_warning`, `success` unchanged. Red → implement → green → commit.
3. **Test (`server.spec.ts` or the apply tool spec)** `apply_change and import_console apply wire the background refresh`, plus `the next console result carries a recorded failure`: seed `done.json` with `failed` newer than the console file → the next `apply_change`, `propose_changeset` and `regenerate_console` results carry `console_warning`; after a successful sync regeneration it is gone. Red → wire `requestConsoleRefresh` from nn-mcp into both `applyWithConsole` calls and `refreshFailureWarning` into the three results → green → commit.
4. **Test** `a sync regeneration during a live worker re-queues the worker`: with a live `lock`, `propose_changeset`'s regeneration also records a refresh request, so the worker's last export covers the proposal. Red → implement → green. Update existing tests that asserted an apply `console` outcome under `INNFO_CONSOLE_REFRESH=off` → commit.

## Not in this plan (reported to the maintainer)

- The `changes` collection embeds the ledger a second time as 3,324 `Change` elements (4.38 MB of the 17.5 MB payload).
- Whether `check_domain`/`validate` re-parse a CSV per citation and look rows up linearly.
- #1667 (browser tree O(n²)); iNNtake's own `recordings.data.mjs` ffprobe calls.
