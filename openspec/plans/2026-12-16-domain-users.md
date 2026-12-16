# Domain users — implementation plan

Backlog entry: [#1637](https://github.com/cogNNitive/cogNNitive/issues/1637). The issue is the spec; this plan only says how.

## Header

- **Goal:** a domaiNN can declare its users (a core `users` bluepriNNt), and the console uses them for identity, attribution, avatars, stewardship and a "My content" filter.
- **Architecture:** users are ordinary kNNowledge elements (`User` concept, compact storage). The console never gets a new payload channel: users already reach it as elements, and the exporter only adds the avatar bytes. Attribution reuses the existing free-text `reviewer` / `author` / run `actor` strings, storing a username when one is picked. Stewardship and "My content" are filter-query operators in the existing `ScopeFilterBar`.
- **Tech stack:** iNNfo Markdown spec, `nn-core` (TypeScript, Vitest), console sources (plain JS, `node --test` with the `bootConsole` helper), `scripts/export-console.mjs`.
- **Lane:** slice 1 is **heavy** (new published spec URL, new core bluepriNNt installed into every new domaiNN): one delta spec at `openspec/changes/domain-users/specs/users-blueprint/spec.md`. Slices 2 and 3 are light.
- **Global constraints (verbatim from #1637):**
  - Everything is declarative. No permission, no enforcement, no hidden content.
  - The header picker is empty by default; `#user=<username>` fills it and wins; remembered in `localStorage` keyed per domaiNN; never prompted on open, only when a first change is sent with no user.
  - Avatar: initials on a colour derived from the username by default; optional image file inside the domaiNN; no external URLs.
  - No field renames: `reviewer` stays `reviewer`.
  - Steward = nearest ancestor listed by any user; conflicts show all.
  - "My content" is off by default, shows a visible banner when on, search reports hidden results, does not persist across sessions; a deep link may turn it on (`#user=lucas&mine=1`).
  - `role: admin | member` is data only.
- **Review focus (input classes no task tests unless listed):**
  1. A domaiNN with **no** users document: every console path must behave exactly as today.
  2. A free-text reviewer that collides with an existing username (case, accents).
  3. Two users declaring the same node, and a user declaring a node that no longer exists.
  4. An avatar path that is missing, outside the domaiNN (`../`), too large, or not an image.
  5. Two domaiNN consoles opened in the same browser (`file://` shares `localStorage`).

## Maintainer decisions after the Terra review (2026-12-16)

- **D-A Publication:** a published console exports users as they are (names, roles, stewardship, avatars). No exporter exclusion; a user who wants no photo leaves `avatar` empty.
- **D-B Stewardship scope:** `steward_of` accepts model and element addresses **and** `blueprint:<name>`. Cascade: element → ancestor elements → model → bluepriNNt. Concepts stay out.
- **D-C Avatar size:** embedded as-is under a 48 KB cap, no downscaling; over the cap → initials plus an export warning.
- **D-E Criteria-based stewardship (Gedanken 2026-12-16):** out of scope. `steward_of` lists nodes only; a criterion such as "every Cold Chain initiative" is listed node by node. If a real domaiNN needs it, a `query:` prefix can be added without breaking values.
- **D-F User vs Person:** separate and never linked; the users spec documents the distinction (curation vs business role).
- **D-D Pending runs:** kept: open runs the user acted in count as pending (Task 3.3).

## Rulings

- `Ruling: avatar is embedded as-is under a byte cap (48 KB), not downscaled — the repo has no image library and adding one for a 64 px thumbnail is not worth a dependency — if wrong, large photos fall back to initials and a resize step is added later.`
- `Ruling: usernames reserved by the gate or the runner (reviewer, agent, engine, unknown) are invalid User slugs, and a prefixed reviewer (chat:<name>) resolves by its <name> part — otherwise a user could be named the pseudonym the gate rejects — if wrong, the validator rejects a legitimate name.`
- `Ruling: a User match is display-only and never claims identity — a bare username and identical free text are the same string, and that is accepted — if wrong, attribution shows an avatar for a namesake.`
- `Ruling: init_domain does not seed a users document — #1637 marks it optional and the free-text reviewer covers bootstrap.`

## File map

| File | Change |
|---|---|
| `iNNfo/specs/bluepriNNts/users/spec_NN.md`, `blueprint.json` | **new** core bluepriNNt: `User` concept, fields `role`, `avatar`, `steward_of` |
| `manifest/source.yaml` | add `users` to `blueprints:` |
| `scripts/blueprint-catalog.mjs` (`CORE_NAMES`) | add `users` |
| `scripts/generate-canonical-registry.mjs` | map `USERS_SPEC_CONTENT` |
| `iNNfo/packages/nn-core/src/scaffold/domain.ts` (`DOMAIN_CORE_BLUEPRINTS`) | add `users` |
| `iNNfo/packages/nn-core/src/schema/canonical-registry.ts` | regenerated (MUST_COMMIT) |
| `openspec/changes/domain-users/specs/users-blueprint/spec.md` | **new** delta spec |
| `scripts/export-console.mjs` | embed avatar bytes for `User` elements |
| `iNNfo/specs/bluepriNNts/console/nn-runtime.js` | picker, per-domaiNN storage, `#user=`, avatars, `steward:` operator, "My content" toggle |
| `iNNfo/specs/bluepriNNts/console/nn-ui.css` | avatar and banner styles |
| `iNNfo/packages/nn-core/src/changeset/engine/apply-change.ts` (~3591) | reviewer of `accept_warnings` fact |
| generated: `nn-console.bundle.js`, `test/fixtures/testlab/domaiNN_console.html` | via `node scripts/regen.js --must-commit` only |

`catalog.json` is lane-owned: never committed in the feature PR.

---

## Slice 1 — core `users` bluepriNNt, picker and avatars (PR 1, heavy)

### Task 1.1 — the `users` bluepriNNt

**Files:** the new spec + `blueprint.json`, the four core lists above, the delta spec.
**Produces:** blueprint `users` `V_0-1-0`, `spec_version: V_0-5-0`, `parent_spec` the same `iNNfo` version `runs` pins today; **no `nature` declaration** (like `blank`), so the document is ordinary content: `roleOf` falls back to `knowledge`, `isConsoleModel` admits it, and neither `CONSOLE_CORE_BLUEPRINTS` nor `CORE_BLUEPRINT_NATURE` (`nature.ts:154`) needs an entry; one concept `User` (element name = display name, slug = username). The `User` description states the separation (decided 2026-12-16): a User is who curates and reviews kNNowledge in cogNNitive; a domain `Person` (and fields such as a manager) is who acts in the business. They may be the same human and are never linked; `steward_of` is curation, not business ownership. Fields on `User`: `role` (`select`, options `admin | member`, default `member`), `avatar` (`string`, domaiNN-relative image path), `steward_of` (`string`, `multiple: true`; each value is a model address, a `model@element` address or `blueprint:<name>`).

Steps:
1. Test `installs users in DOMAIN_CORE_BLUEPRINTS` in `iNNfo/packages/nn-core/tests/scaffold/domain.test.ts`: the list contains `users`. Run, observe RED.
2. Write the spec, `blueprint.json` and the delta spec (each normative sentence on one line; `npm run check:openspec`). Add `users` to the four lists.
3. Run `node scripts/generate-canonical-registry.mjs`; the existing parity tests (`installs exactly the bluepriNNts the catalog publishes as core`, `points every installed core bluepriNNt at a published spec`) and `canonical-registry.test.ts` must pass. The catalog parity reads `catalog.json`: regenerate it locally to run the test, do not commit it.
4. Test `validate_blueprint accepts users` (nn-core blueprint validation suite): the new spec validates with no diagnostic. GREEN.
5. Integration test `a scaffolded domaiNN with a users document exports its User elements` (scaffold via `planDomainScaffold`, write a `users_NN.md`, run the exporter, assert two `User` elements in the payload). A hand-built payload does not count.
6. Test `rejects a reserved username` (`reviewer`, `agent`, `engine`, `unknown`) in the users validation.
7. Add a `users_NN.md` with two users to `test/fixtures/testlab` (it feeds every later console test). Commit.

### Task 1.2 — the header picker

**Files:** `nn-runtime.js` (`REVIEWER_STORAGE_KEY` at :30, `getReviewerName`/`setReviewerName` :141–173, `buildReviewerChip` :1364), new test `test/console-user-picker.test.mjs`.
**Consumes:** `User` elements from the payload (`concept === 'User'`).
**Produces:** `usersOf(state) -> Array<{ username, name, role, avatar }>`; storage key `nn_reviewer_name:<domainKey>`, where `domainKey` is the exporter's `baseDomainId` (`export-console.mjs:3779`) exported as a new meta field: the scoped `domainId` carries a `::scope:` suffix and would split one domaiNN into several identities.

Tests (each RED first):
- `lists the domaiNN users in the reviewer field` — with two `User` elements the input offers both (a `<datalist>`), and free text is still accepted.
- `keeps the field empty when no user is chosen` — no stored name, no hash: empty value, no prompt on boot.
- `#user= fills the field and wins over storage` — stored `ana`, hash `#user=lucas` → `lucas`.
- `stores the name per domaiNN` — two boots with different `domainKey` keep different names; two scoped consoles of one domaiNN share one.
- `#user= and mine= are read once at boot` — they set the picker and the toggle, then leave the hash (`buildViewHash` rebuilds it on every tab change and would drop them anyway).
- `falls back to memory when storage throws` (sandboxed iframe).
- `with no users document the field behaves as today` — Review focus 1.
- The existing ask-on-send prompt (`askReviewerName`, :181) keeps its tests green: it is already the "prompt on first send" of #1637.

Picking a user stores the **username**; free text stores what was typed (today's behaviour).

### Task 1.3 — avatars

**Files:** `scripts/export-console.mjs` (reuse `insideRoot` and `EMBED_MIME` from the embed path at ~2100–2155, but `stat` the size **before** reading and check the magic bytes: PNG, JPEG, GIF, WebP only; SVG excluded; resolve the real path so a symlink cannot leave the domaiNN), `nn-runtime.js`, `nn-ui.css`; tests in `test/console-export.test.mjs` and a new `test/console-avatar.test.mjs`.
**Produces:** each `User` element carries `avatarData: { mime, data }` when embedded; console helper `renderAvatar(doc, user, size) -> HTMLElement`.

Tests:
- Exporter: `embeds a user avatar under the cap`; `omits an avatar over 48 KB, missing, outside the domaiNN (also via symlink), mislabelled (a `.png` that is not a PNG), or an SVG` (Review focus 4), each leaving the element without `avatarData` and emitting an export warning.
- Console: `renders initials with a colour stable for a username` (same username → same colour across boots); `renders the embedded image when present`; the picker shows the chosen user's avatar.

Finish the slice: `node scripts/regen.js --must-commit`, commit only listed paths, PR.

---

## Slice 2 — attribution (PR 2, light)

### Task 2.1 — `accept_warnings` reviewer

**Files:** `apply-change.ts:3591`, its spec suite.
- Test `records the changeset reviewer, not the change author, on provenance_accepted`: a changeset with `author: agent` and `reviewer: lucas` → fact `reviewer: lucas`. RED, then change the expression to prefer `csDoc.frontmatter.reviewer`, falling back to today's chain. GREEN.

### Task 2.2 — "Proposed by" / "Approved by"

**Files:** `scripts/export-console.mjs` (~3488–3530: Change elements carry `author` and `status` only), `nn-runtime.js` (change rendering), review sheet in `review.js`.
- Exporter test `Change elements carry their changeset reviewer, origin and run`: copy the changeset frontmatter `reviewer`, `origin` and `run` onto each Change element, raw (the sealed values are never rewritten; `hasher.ts:104`).
**Consumes:** `usersOf`, `renderAvatar`.
- Test `shows the author and reviewer with avatars when they are users`, and `shows plain text when they are not` (Review focus 2: match is exact on username, case-insensitive, no accent folding).
- Labels: "Proposed by" (`author`); "Approved by" (`reviewer`) **only** when the change status is applied and a reviewer is present. Tests: `a proposed change shows no Approved by`; `an applied change without reviewer shows none`; `chat:lucas resolves to lucas`.
- Regression test: picking a user still produces the same changeset filename slug and a valid seal (`nn-fsa.js`, `provenance.spec.ts`).

### Task 2.3 — run actors

**Files:** run sheets `iNNfo/specs/bluepriNNts/runs/assets/console-sheet-procedure-run.js` and `console-sheet-step-run.js`.
- Test `shows the run actor as a user with avatar` and the text fallback. The MCP side is unchanged: `actor` is already free text, so an agent passes the username.

Finish: regen `--must-commit`, PR.

---

## Slice 3 — stewardship and "My content" (PR 3, light; needs slice 1)

### Task 3.1 — steward resolution

**Files:** `nn-runtime.js` (filter atoms: `matchAtom` :822), new test `test/console-steward.test.mjs`.
**Produces:** `stewardsOf(el, users) -> string[]` (usernames). An element's stewards = users whose `steward_of` contains its `model@slug`; if none, the nearest ancestor element (hierarchy parent chain); if none, its model address; if none, `blueprint:<its bluepriNNt>`. Filter operator `steward:<username>`. Also `stewardsOfAddress(address, users, payload) -> string[]` for a Change target whose element does not exist yet (`add_element`, `add_model`): resolve the deepest existing node of the address (parent element, then model, then the bluepriNNt of the model or of the distributed concept), never return empty just because the element is new.
**Cascade follows containment only** (heading nesting, a distributed instance's hierarchical id): never references (`@slug` fields) or matrices. A Program steward does not cover the Initiatives the program governs through a matrix; that is by design.

Tests:
- `an element inherits the steward of its nearest ancestor`; `a direct declaration beats an ancestor's`; `a model-level declaration covers every element of the model`; `a blueprint:<name> declaration covers every model of that bluepriNNt, including one added after the declaration`.
- Fixture shaped like the Brightwater showcase domaiNN (Gedanken of 2026-12-16): a flat model (innovation: Program, Person, Initiative as siblings), a nested one (projects: Phase `##` > Milestone `###`, Tasks as root siblings) and a distributed collection (stakeholders instances). Tests: `a phase steward covers its milestones but not the tasks beside it`; `a program steward covers no initiative linked only by a matrix`; `blueprint:stakeholders covers a stakeholder instance added later`; `an add_element change targeting a new element resolves to its parent's steward`; `an add_model change for a new instance resolves to the bluepriNNt steward`.
- `two users on one node are both stewards`; `a steward_of address that resolves to nothing is ignored` (Review focus 3).
- `steward:lucas keeps only lucas's elements`.
- The element sheet shows "Steward" with avatars (inverse view: area → steward).

### Task 3.2 — "My content" toggle

**Files:** `renderFilterBar` (:1507), `nn-ui.css`, new test `test/console-my-content.test.mjs`.
**Behaviour:** toggle visible only when a user is chosen; on = adds the atom `(steward:<me> OR author:<me>)` to the query. `author:` is a **new** operator: exact, case-insensitive match on a Change element's `author` (prefix-stripped); `field:author|…` is a relation match (`nn-runtime.js:834`) and must not be used, so the active-pills row already shows it; plus a banner "Showing only your content · Show all".

Tests:
- `hides the toggle with no user`; `toggle on narrows to stewarded or authored elements`; `banner shows and Show all clears it`.
- `search reports results hidden by My content` (count of matches the atom removed).
- `does not persist across boots`; `#user=lucas&mine=1 boots with it on`.

### Task 3.3 — pending for me

**Files:** `nn-runtime.js` (filter operator), test in `test/console-my-content.test.mjs`.
**Produces:** operator `pending:<username>` = proposed Change elements whose target's stewards include the user, plus open runs (lifecycle not terminal) that appear as the `run` of a Change element whose `author` is the user (the run history is its changesets, `runs/spec_NN.md:233`). When the export carries no changes, no run is pending: say so in the view, do not guess. "My content" ORs it in.
- Tests: `a proposed change in my area is pending for me`; `an applied change is not`; `an open run I acted in is pending, a completed one is not`; `a run with two actors is pending for both`; `a change I authored with no run context marks no run as mine`; `an export without changes reports no history`.

Finish: regen `--must-commit`, PR.

---

## Self-review

- Every row of the #1637 decision table maps to a task: 1→1.2, 2→1.1, 3/3b→1.1/1.3, 4→2.1/2.2, 5→3.1, 6→3.2, 7→3.2, 8→2.3/3.3, 9→1.1, 10→nothing to build.
- Names used across tasks: `usersOf`, `renderAvatar`, `stewardsOf`, `steward_of`, `steward:`, `pending:`.
- Hot files (`nn-runtime.js`, `apply-change.ts`, `canonical-registry.ts`, console bundle, TestLab fixture) are serial by construction: the three PRs land one after another, never in parallel.
