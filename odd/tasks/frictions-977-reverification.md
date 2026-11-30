# Frictions #977 — re-verification against current `main`

Verification-only pass. No source was changed. Every verdict below is evidence from
`origin/main` at `e0e18b83e` (Merge PR #1118), read through
`git ls-tree` / `git grep origin/main --` / `git show origin/main:<path>`, never the
worktree.

Issue #977 asked for exactly this before any item is worked on: *"Not re-verified against
main after #884, #900 and #936. Reproduce each item on current main before working on it,
and split it into its own issue when someone takes it."* This document is that
reproduction pass and the proposed split. Issue #977 itself is left untouched and open.

Two prior warnings from the issue are honoured: the sessions ran mostly on
`deepseek-v4.1-flash`, so some items are the agent not following an instruction rather
than a product defect, and those are marked **MODEL ARTEFACT** with the reason.

## Item flagged in advance: `add_model` vs `procedures/`

**ALREADY FIXED.** `apply-change.ts` plans each `add_model` placement before it writes:

- `iNNfo/packages/nn-mcp/src/tools/apply-change.ts:1140-1157` — the block resolves the
  concept's storage from the blueprint's own declarations
  (`placementForDeclarations`, for a distributed concept whose first instance is being
  created) and only then falls back to `domainIndex.placementFor(...)`.
- `iNNfo/packages/nn-mcp/src/tools/apply-change.ts:1122-1125` — a change with no
  `concept`, or naming a compact concept, is the only case that "keeps the
  `kNNowledge/<id>_NN.md` path" (line 1124). That is the documented intent, not the
  defect the issue described.
- `apply-change.ts:1179` — a compact placement `continue`s; anything else computes
  `join(rootDir, placed.folder, placed.file)` and refuses a path outside the domain.

The other half is fixed too, and independently: `49d0ec5d8` (PR #900,
`fix(nn-mcp): resolve procedure_start ids in installed blueprints`) taught
`procedure_start` to resolve an id that no scope declares when exactly one installed
package declares it, and to name every candidate when several do. Test coverage lives at
`iNNfo/packages/nn-mcp/test/procedure-runner.test.ts:231-232` ("The reported case: a
procedure is shipped by a bluepriNNt package, not by a scope, so
`validate_blueprint` and `list_blueprint_procedures` see it while `procedure_start` said
`PROCEDURE_NOT_FOUND`") and `test/procedure-runner.test.ts:283-303` proves an id only a
blueprint package ships now starts from `"."`.

So the symptom has two independent fixes: `add_model` honours placement, and
`procedure_start` resolves blueprint-shipped procedures even when placement was not the
cause. Nothing to split.

## Verdict table

| # | Section | Item (short) | Verdict | Evidence |
|---|---|---|---|---|
| 1 | 1 Review flow | Nobody writes `plan.json`, export refuses the verdict | **STILL PRESENT** | No production writer: `plan.mjs:21-23` defines `PLAN_FILENAME`/`planPath` but only tests import them. `pipeline.mjs` writes no plan file. |
| 2 | 1 Review flow | Collector publishes `planHashes: {}`, hashes never match | **STILL PRESENT** | `assets/console-view-conntent.data.mjs:296` hardcodes `planHashes: {}` while `pipeline.mjs:544` computes real ones → `preview-subject.mjs:50` returns `planHash: null` on the console path. |
| 3 | 1 Review flow | `review_gates:: []` skips avatar synthesis | **CANNOT REPRODUCE** (documented behaviour) | `procedures/produce_an_episode_procedures_NN.md:117-118` states a gate absent from `review_gates` is skipped by design; `pipeline.mjs:501,566-582`. |
| 4 | 1 Review flow | Pasted approval refused `GATE_UNDECLARED`; `catch` swallows the cause | **STILL PRESENT** | `apply-change.ts:2316-2319` — `try { … } catch { gates = undefined }`; two causes collapse into `gates.ts:55-62`. `BLUEPRINT_UNRESOLVED` exists (`apply-change.ts:1164,1335,2091,2693,2807`) but not here. |
| 5 | 1 Review flow | Console should show every scene a gate requires; warn "reopens N" | **STILL PRESENT** | `assets/console-view-conntent.data.mjs:330` builds scenes only from `(parsed.scenes \|\| [])`; gate rows filtered by rendered scene at `:373`. No `reopens N` aggregate anywhere. |
| 6 | 2 Installation | Installed `coNNtent` lacked `assets/` | **ALREADY FIXED** | `iNNfo/specs/bluepriNNts/coNNtent/assets/console-view-conntent.{js,css,data.mjs}` on main (`a9b6736dc`, 2026-11-27 — after collection on 11-26); `spec.ts:762-770` + `resolver-node.ts:336` copy the whole package including `assets/`. |
| 7 | 2 Installation | Old MCP process keeps running; nothing says "restart the MCP" | **STILL PRESENT** | No restart/staleness hint: only the handshake `version` (`server.ts:104`) and the per-result `version:` envelope (`server.ts:14-16`); neither compares installed vs running. |
| 8 | 2 Installation | `init_domain` brings no parent chain; `PARENT_RESOLUTION_FAILED` | **STILL PRESENT** | `init-domain.ts` (76 lines) has no parent logic; `validate.ts:873-877` emits `PARENT_RESOLUTION_FAILED`. A transitive resolver exists (`resolver-node.ts:549`) but no init/hydrate tool calls it. |
| 9 | 2 Installation | `check_domain` should warn when a declared view has no assets | **CANNOT REPRODUCE** | `check-workspace.ts` (528 lines) has no view-vs-asset check and no "declared view" concept exists; `VIEW_ASSETS`/`MISSING_VIEW` grep returns nothing. |
| 10 | 3 `add_model` | `add_model` ignores placement, `procedure_start` misses it | **ALREADY FIXED** | `apply-change.ts:1140-1157` (placement honoured) + `49d0ec5d8` (PR #900, blueprint-shipped ids resolve); tests `procedure-runner.test.ts:231-303`. See the section above. |
| 11 | 3 `add_model` | Templates ship "Example" elements, `remove_model` fails | **MODEL ARTEFACT** | No `Example` elements ship in any `bluepriNNts/*/spec_NN.md` or `samples/`. `REMOVE_REQUIRES_INSTANCE` (`apply-change.ts:1936`) fires only for a compact model, unrelated. |
| 12 | 3 `add_model` | Wrote to `~/.agents/mcp`; `root` vs `domain` params differ | **MODEL ARTEFACT** (claim partly wrong) | Params are uniformly `domain`; no `root` arg (`server.ts:1094…1453`). Real residual gap: `server.ts:88-93` falls back to `cwd` silently when no domain resolves — worth its own issue (see split #4), but it is not "parameter naming". |
| 13 | 4 Blueprint errors | Voice `Friendly_Person_Es`, provider 1401, engine admits only `English_*` | **MODEL ARTEFACT** | `video-guard.mjs:76-95` lists 17 exact MiniMax names **plus** `'English_*'` — not English-only; `:174-176` accepts exact or glob. The catalog registers `Friendly_Person_Es` (`model-catalog_coNNtent_NN.md:155-159`), resolved via `tts-options.mjs:60-70`. No `1401` handling exists, so it is a provider code passed through. |
| 14 | 4 Blueprint errors | V_0-7-0 line 221 says WikiLink `[[X]]`, runtime needs `@slug` | **STILL PRESENT** | `iNNfo/specs/iNNfo_V_0-7-0_NN.md:221` verbatim; the **current** V_0-9-0 repeats it at `:254` while `:123-125` contradict it. Runtime rejects at `nn-core/src/address/parse.ts:136-140`. |
| 15 | 4 Blueprint errors | Two invented icons broke the console; validate at compile time | **STILL PRESENT** | `console/nn-icons.js` `ICONS` map; `icon(name)` silently falls back to a placeholder. No `INVALID_ICON` code in nn-core/nn-mcp; no allowed-list message. |
| 16 | 5 Drive/Windows | Drive has no hard links, `EISDIR`, no copy fallback | **STILL PRESENT** (partial) | Copy fallbacks exist for `EXDEV/EPERM/EACCES/EMLINK/ENOTSUP` (`stage-assets.mjs:24`, `delivery.mjs:62-67`) but **`EISDIR` is in neither set**, so that drive still throws. |
| 17 | 5 Drive/Windows | `desktop.ini` blocks `init_domain`; `_sync-backup-*`/`_quarantine-*` duplicate a view | **STILL PRESENT** | `init-domain.ts:45-51` refuses any non-empty dir (`DOMAIN_DIR_NOT_EMPTY`) with no ignore list; `desktop.ini` is filtered elsewhere (`scanner-core.js:58`) but not here. No `_sync-backup`/`_quarantine` handling anywhere. |
| 18 | 5 Drive/Windows | View ids should be case-insensitive | **CANNOT REPRODUCE** | There is no "view id" concept to make case-insensitive; case-insensitive matching already exists for module→concept (`skew.ts:41`) and blueprint dirs (`resolver.ts:429`). Same missing concept as #9. |
| 19 | 6 Vocabulary | Internal vocabulary leaks ("blank V_0-4-1", "Scene Kind", "gate") | **STILL PRESENT** | `skills/nn-conntent/SKILL.md:68,72,116-117,205` use the leaky terms directly; no "translate for the user" rule and no documented `hydrate_blueprint` + `init_domain` sequence anywhere. |
| 20 | 6 Vocabulary | Long renders show no progress | **STILL PRESENT** | `compile.mjs:1459-1495` `cliReporter` handles `plan`, `tts-done`, `media-done`, `render-start` (one line) and nothing during the render loop; `render.mjs:166` passes `onProgress` which is never ticked per frame. |
| 21 | Minor | `match ratio 0.82 < 0.9` blocks the animatic instead of warning | **STILL PRESENT** | `captions-stage.mjs:307,322-326` throws `ProduceStop('caption-alignment-failed', …, exitCode: 1)`; a hard stop, not a warning. |
| 22 | Minor | Animatic does not label the static avatar as a placeholder | **STILL PRESENT** | `animatic.mjs:14-43` re-renders the composition with width/fps only; no badge/overlay path; the "still" is acknowledged only in comments (`animatic.mjs:4-5`). |

## Counts

Issue #977 carries **19 checkbox lines**; both "Minor" items are foldable rows 21 and 22,
so this pass measures **22 distinct claims** (the 19 boxes split into the individual
sentences they make).

| Verdict | Count | Rows |
|---|---|---|
| STILL PRESENT | 14 | 1, 2, 4, 5, 7, 8, 14, 15, 16, 17, 19, 20, 21, 22 |
| ALREADY FIXED | 2 | 6, 10 |
| MODEL ARTEFACT | 3 | 11, 12, 13 |
| CANNOT REPRODUCE | 3 | 3, 9, 18 |

Total 22. The pre-flagged `add_model`/placement claim is row 10 and is ALREADY FIXED.

## Notes on the two warnings the issue carried

- **Model artefact cases.** #13 is the clearest: the guard *does* admit
  `Friendly_Person_Es`, and it is not English-only — the 1401 comes back from the provider
  untouched, so an agent reading that as "the engine rejects Spanish voices" inferred a
  defect that is not in the code. #11 and #12 are the same shape: no `Example` elements
  ship, and the `root`/`domain` split the report describes does not exist (the real,
  narrower gap in #12 is a silent `cwd` fallback and is proposed as its own issue below).
- **Spec-version staleness.** #14 is present but in a superseded document; the fix belongs
  to the current V_0-9-0, which contradicts itself between `:123-125` and `:254`. That makes
  it a spec-consistency item, not a runtime item.

## Proposed split — one issue per STILL PRESENT item, grouped by surface

No two issues below touch the same surface. Surfaces are: the `coNNtent` console view,
the `coNNtent` pipeline scripts, `nn-mcp` gate declarations, `nn-mcp` workspace
resolution, the iNNfo spec, the core icon renderer, and the skill text. Items that share a
file family are grouped into one issue rather than split, so that one PR per issue is
possible.

---

### A. `plan.json` is never written, so no preview verdict can ever match

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/` (engine) +
`assets/console-view-conntent.data.mjs` (console) — *items 1 and 2*

Title: `fix(conntent): write plan.json from produce and feed its hash to the console`

Body:

> `plan.mjs:21-23` defines `PLAN_FILENAME = 'plan.json'` and `planPath()`, but nothing in
> `scripts/` imports them: the only importers are two tests, and
> `test/plan-path.test.mjs:25` creates the file itself, so the suite passes against a
> writer that does not exist. The engine path does compute a real hash
> (`pipeline.mjs:544`), but the console hardcodes `planHashes: {}`
> (`assets/console-view-conntent.data.mjs:296`), so `preview-subject.mjs:50` returns
> `planHash: null` for every scene. A preview gate rejects verdicts with a missing plan
> hash (`gates.mjs:115-118`) and reopens whenever `latest.planHash !== planHash` (`:143`),
> so on the console path every verdict reopens and the export refuses it.
>
> Scope: (1) have `produce` persist `plan.json` before spend; (2) stop hardcoding
> `planHashes: {}` in the console data layer and read the per-scene hashes the pipeline
> already produces; (3) add a test that fails when `plan.json` has no writer — the current
> test manufactures its own fixture.

---

### B. `GATE_UNDECLARED` cannot tell "not declared" apart from "blueprint unresolvable"

**Surface:** `iNNfo/packages/nn-mcp/src/tools/apply-change.ts` — *item 4*

Title: `fix(nn-mcp): report a gate whose blueprint cannot be resolved as BLUEPRINT_UNRESOLVED`

Body:

> `apply-change.ts:2313-2319` resolves the model's blueprint inside a `try` and sets
> `gates = undefined` in the `catch`, discarding the cause. `gateDeclarationProblems` then
> sees no declarations and reports `GATE_UNDECLARED: … declares no gate "script"`
> (`nn-core/src/changeset/gates.ts:55-62`) even when the gate *is* declared and the
> blueprint simply failed to resolve (`resolveBlueprintForKnowledge` returns
> `{template: null}` for a `parent_spec` with no name/url, and rethrows on
> `SpecResolutionError`). The sibling code `BLUEPRINT_UNRESOLVED` is already used on five
> other paths in the same file (`:1164`, `:1335`, `:2091`, `:2693`, `:2807`) but not this
> one; `apply-change.ts:1984-1990` already tracks `entry.blueprintUnresolved` for the
> write-policy path.
>
> Scope: keep the caught error and, when the blueprint did not resolve, reject with
> `BLUEPRINT_UNRESOLVED` naming the blueprint; reserve `GATE_UNDECLARED` for a blueprint
> that resolved and genuinely does not declare the gate. Add the undiscovered case to
> `review-gate-apply.test.ts` (today `:199-201` only covers the truly-undeclared branch).

---

### C. The console cannot show a gate's scene, nor warn how many approved scenes reopen

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/assets/console-view-conntent.{data.mjs,js}` — *item 5*

Title: `feat(conntent-console): render a gated scene the episode does not contain and warn "this reopens N approved scenes"`

Body:

> The scene list comes only from the episode document
> (`console-view-conntent.data.mjs:282,330` — `(parsed.scenes || []).map(...)`), and gate
> rows are filtered per rendered scene (`:373`,
> `gates.filter(g => g.scene === sceneSlug)`). A gate that names a scene the document does
> not carry — the reported injected `outro` — therefore appears nowhere with a body; the
> pending inbox renders the row but no scene (`console-view-conntent.js:509-522`). There is
> also no aggregate warning: `reopenCause` is a per-scene `{kind, detail}` rendered one
> line per item (`console-view-conntent.js:518-520`), and no "reopens N" wording exists.
>
> Scope: include a gate-required scene in the list even when the document omits it; count
> the approved scenes a pending change would reopen and render one banner with that count
> before apply.

---

### D. A server started where no domaiNN resolves writes silently into its own `cwd`

**Surface:** `iNNfo/packages/nn-mcp/src/server.ts` (root resolution) — *item 12, the residual gap*

Title: `fix(nn-mcp): refuse a mutating tool when no domaiNN root resolves instead of falling back to cwd`

Body:

> `resolveRootDir` returns `env.INNFO_DOMAIN_DIR ?? findDomainRoot(cwd) ?? cwd`
> (`server.ts:88-90`), captured once at boot (`:93`). Read tools do refuse with
> `NO_DOMAIN_ROOT` (`server.ts:1102-1116`), which is why the reported symptom looked fixed
> for reads — but nothing refuses a **write** when the fallback is plain `cwd`. A server
> started in a non-domain directory (the report observed `~/.agents/mcp`; `~/.agents` is a
> legitimate read source for blueprints at `spec.ts:490-491`, so the directory is on the
> code path) then targets its own cwd for mutations. The report also claims the parameter
> is `root` in some tools; that part does not hold — every handler reads
> `args.domain` (`server.ts:1094…1453`), so the issue should state only the fallback.
>
> Scope: refuse mutating tools with `NO_DOMAIN_ROOT` when the resolved root is not a
> domaiNN, and keep the explicit `domain` argument as the documented override.

---

### E. The iNNfo spec still requires WikiLink `[[X]]` while the runtime rejects it

**Surface:** `iNNfo/specs/iNNfo_V_*-NN.md` — *item 14*

Title: `fix(blueprints): drop the MUST-WikiLink requirement for reference fields from the current iNNfo spec`

Body:

> `iNNfo_V_0-7-0_NN.md:221` requires a `type:: reference` value to be formatted as
> `[[Target Element]]`; the runtime rejects any value starting `[[` or ending `]]`
> (`nn-core/src/address/parse.ts:136-140`, `removedForm(…, 'wikilink reference',
> '[[Name]]')`). The current spec, **V_0-9-0**, repeats the same MUST at `:254` while
> `:123` and `:125` say the opposite — that a title-qualified wikilink is "not an address"
> and prose `[[target]]` must be qualified by element slug. So the current document
> contradicts itself inside 130 lines, and an agent following line 254 writes an address
> the runtime refuses.
>
> Scope: reconcile V_0-9-0 `:254` with `:123-125` and the runtime's `@slug` address form.
> V_0-7-0 is historical and must not be edited.

---

### F. Invented icons are silently replaced; validate them and list the valid set

**Surface:** `iNNfo/specs/bluepriNNts/console/nn-icons.js` + `nn-core` — *item 15*

Title: `feat(nn-core): refuse an unknown icon at compile time and list the valid icons in the error`

Body:

> `console/nn-icons.js:11+` holds a fixed `ICONS` map and `icon(name)` returns a
> placeholder `<svg>` for anything absent — no error, no hint. Nothing validates an icon
> name: no `INVALID_ICON` code exists in `nn-core` or `nn-mcp`, and the field plumbing
> (`nn-core/src/schema/extract.ts:94`, `mutate.ts:514`) passes the value through. Two
> invented icon names therefore reach the console and render as placeholders instead of
> failing where the author can see it.
>
> Scope: validate the icon against the known set during compile, and make the error name
> the offending icon plus the valid ones.

---

### G. The render pipeline's hard-link fallback does not cover `EISDIR`

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/` (stage/delivery) — *item 16*

Title: `fix(conntent): fall back to a copy when linking reports EISDIR`

Body:

> Two fallbacks exist: `stage-assets.mjs:24` `LINK_FALLBACK_CODES = {'EXDEV','EPERM','ENOTSUP'}`
> → `copyFileSync(..., COPYFILE_FICLONE)` (`:78-105`, added by `cc0119873`), and
> `delivery.mjs:62-67` on `['EXDEV','EPERM','EACCES','EMLINK','ENOTSUP']` (`7d0b2aa89`).
> `EISDIR` is in neither set and appears nowhere in the pipeline, so a filesystem that
> reports it on `linkSync` — the reported Drive case — throws instead of copying.
>
> Scope: add `EISDIR` to both fallback sets (or, better, make the fallback code list one
> shared constant), with a test that injects the error.

---

### H. `init_domain` refuses a directory holding `desktop.ini`, and nothing skips backup folders

**Surface:** `iNNfo/packages/nn-mcp/src/tools/init-domain.ts` — *item 17*

Title: `fix(nn-mcp): let init_domain ignore Windows shell files instead of refusing the directory`

Body:

> `init-domain.ts:45-51` returns `DOMAIN_DIR_NOT_EMPTY` whenever `readdir(root).length > 0`,
> so a lone `desktop.ini` blocks the scaffold. The rest of the product already filters that
> file — `skills/nn-sources/scripts/lib/scanner-core.js:58` and
> `skills/nn-preflight/scripts/preflight-check.js:354` — so `init_domain` is the outlier.
> `_sync-backup-*` / `_quarantine-*` folders are handled nowhere in the repository, so a
> backup copy of a view duplicates it in any scan.
>
> Scope: ignore OS shell files (`desktop.ini`, `Thumbs.db`, `.DS_Store`) when deciding the
> directory is empty, and skip `_sync-backup-*` / `_quarantine-*` in the same discovery
> paths that already filter `desktop.ini`.

---

### I. Nothing tells the user that a long render is still running

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/` (compile/render) — *item 20*

Title: `feat(conntent): report per-frame progress during a long render`

Body:

> `render.mjs:47` accepts `onProgress` and `:166` passes it into `tryHyperframesRender`,
> but `cliReporter` (`compile.mjs:1459-1495`) only handles `plan`, `tts-done`,
> `media-done` and `render-start`, and `render-start` prints a single line
> (`🎬 Renderizando N frames...`, `:1494`). Nothing ticks during the render loop, which is
> why the user asked "¿Cómo va esto?" three times.
>
> Scope: emit a progress event per rendered frame or per output format from
> `tryHyperframesRender` and print it from `cliReporter` at a sane cadence.

---

### J. The animatic fails hard on caption alignment and does not mark the still avatar

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/scripts/lib/` (captions/animatic) — *items 21 and 22*

Title: `fix(conntent): warn on low caption match in the animatic and label the still avatar as a placeholder`

Body:

> Two minor items share these files. `captions-stage.mjs:307` treats a coverage below
> `CAPTION_MATCH_MIN` as fatal — `ProduceStop('caption-alignment-failed', …, exitCode: 1)`
> at `:322-326` — so an animatic is blocked instead of flagged. And `animatic.mjs:14-43`
> re-renders the composition with only width/fps overrides: nothing marks the static
> character pose as a placeholder, and the fact that it *is* a still is recorded only in
> comments (`animatic.mjs:4-5`, `pipeline.mjs:502`).
>
> Scope: downgrade the animatic's caption mismatch to a warning (keeping the hard stop for
> a real delivery), and overlay a placeholder label on the still avatar in the animatic.

---

### K. The coNNtent skill uses internal vocabulary and never states the install order

**Surface:** `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/SKILL.md` — *item 19*

Title: `docs(conntent): keep internal terms out of user-facing language and state the install sequence`

Body:

> `SKILL.md:68` ("Every `kind::` names a `Scene Kind`"), `:72` ("takes no chrome"),
> `:116-117` and `:205` ("review gate", "budget gate") hand the agent the internal terms
> with no rule about who they are for, and the skill never states that a domain is set up
> by `hydrate_blueprint` followed by `init_domain` — grep for either name in the skill
> returns nothing. That is what forced the user to deduce the sequence and to be asked
> about "blank V_0-4-1" and "`fixed: after:gancho`".
>
> Scope: add a short "who you are talking to" rule mapping each internal term to the
> plain-language phrase to use instead, and one explicit setup sequence.

---

### L. An updated nn-mcp gives no hint that the running process is stale

**Surface:** `iNNfo/packages/nn-mcp/src/server.ts` + `skills/` — *item 7*

Title: `feat(nn-mcp): say when the running server is older than the installed bundle`

Body:

> The server exposes a build-time `version` in the handshake (`server.ts:104`) and per
> result (`server.ts:14-16`), but nothing compares it with what is installed, so after a
> package update the old process keeps answering and every symptom reads as a product bug.
> Grep for a restart hint over `src/` and `skills/` returns only unrelated hits.
>
> Scope: compare the running version with the installed one on first call and return a
> one-line notice naming the restart when they differ.

---

### M. `init_domain` writes a manifest that points at a parent it never fetches

**Surface:** `iNNfo/packages/nn-mcp/src/tools/init-domain.ts` + `resolver-node.ts` — *item 8*

Title: `feat(nn-mcp): resolve the parent spec chain in init_domain and hydrate_blueprint`

Body:

> `init_domain` writes a manifest pointing at a remote `DOMAIN_BLUEPRINT_URL`
> (`nn-core/src/scaffold/domain.ts:50-70`) and fetches nothing; `init-domain.ts` has no
> parent logic, and `hydrate_blueprint` explicitly "Never downloads"
> (`server.ts:520-521`). A transitive resolver already exists
> (`resolver-node.ts:549` `resolveParentChainNode`) but no init or hydrate tool invokes it,
> so both domains hit `PARENT_RESOLUTION_FAILED` (`validate.ts:873-877`) and the user
> copied `defiNNe_V_0-1-0_NN.md` by hand.
>
> Scope: have `init_domain` (and/or an explicit `--with-parents` on `hydrate_blueprint`)
> walk and install the parent chain through the existing resolver, and name the missing
> parent in the failure.

---

### Items deliberately **not** split

- **Pre-flagged `add_model`/`procedures/`** and **`assets/`** — already fixed (`apply-change.ts:1140-1157`, `49d0ec5d8`, `a9b6736dc`); nothing to file.
- **`review_gates:: []` skipping the avatar** — documented behaviour (`produce_an_episode_procedures_NN.md:117-118`), not a defect.
- **`check_domain` view assets** and **case-insensitive view ids** — both rest on a "declared view" concept the product does not have; filing either would ask for a feature the issue did not describe. Recorded as CANNOT REPRODUCE.
- **"Example" elements**, **`root` vs `domain`**, **`Friendly_Person_Es`** — model artefacts, with the one real residual from the second filed as issue **D**.

## Handoff

Thirteen issues (A–M) cover the fourteen STILL PRESENT rows; items 21 and 22 share one
issue (J) because they touch the same two files. Every issue names a distinct surface, so
none collides with another. Issues were **not** created: this document is the list for the
orchestrator to file.
