# coNNtent and the bundle — decision document

Session worktree: `t3/separate-content-blueprint` · base `main` @ `66a4e32ac` · analysis only, no code change.

Question (maintainer, 2026-11-28): *"coNNtent no debería estar dentro del bundle, sino
dentro de la blueprint autónoma, independiente, distribuible, según es la nueva arquitectura."*

---

## 0. Decisions locked in the 2026-11-28 grill

1. **The inclusion test:** core = the unit the engine needs to exist. It is mechanically
   checkable, not a matter of taste: production code in `nn-mcp` + `nn-core` names 8 of the
   bundled units and names `coNNtent` **zero** times (all 8 hits are `.spec.ts`).
2. **`coNNtent` leaves the default install, not the published tree.** The channel's
   `distribution_url` points at the published `iNNfo/specs`; `DISTRIBUTION_PATHS`
   (`release-keys.js:69-78`) keeps copying all 23 regardless of the manifest.
3. **A fresh user gets it through `install --blueprint coNNtent`, which must work.** Fix the
   source condition at `skills-commands.js:1778-1787` so the built-in `DEFAULT_CHANNELS`
   counts; without it the only install path today is the manifest entry we are deleting.
4. **Packaging is declared, not inferred:** `package: true` in the unit's `blueprint.json`.
   It is a true statement about content, unlike a `core` flag, which would let any publisher
   claim our default install.
5. **`manifest/source.yaml` is the single declaration**; `blueprint-catalog.mjs` reads its
   `blueprints:` section to derive `tier`, with the path injectable so fixtures keep working.
6. **Discovery belongs in `status`**, which already downloads the catalog
   (`skills-commands.js:1197-1202`) and is the command the published manifest tells every
   fresh agent to run first. A section listing uninstalled catalog units and the exact
   command. Not in `nn`: that is a published trigger and a `skills` release for a video-only
   option.

---

## 1. The distinction, in one sentence, and where it lives

> **Core** is the set of units a bare `install`/`bootstrap` puts on every machine without
> being asked. Every other unit is installed by name from a channel. This is a statement
> about **who receives the unit by default**, not about capability, quality, or which
> repository the bytes live in.

One source of truth must therefore be the **distribution inventory**, `manifest/source.yaml`,
and `catalog.json`'s `tier` must be *derived* from it. Today the dependency runs the other
way: `CORE_NAMES` in the generator decides the tier, `manifest/source.yaml` is a hand-kept
second copy, and nothing compares them.

Why not put the flag in `blueprint.json`: "bundled by default" is a property of *our*
distribution, not of the unit. A third-party publisher could set `bundled: true` and claim a
privilege only our own manifest can grant. Note this is the opposite conclusion from D4
(a unit declares its own version, a channel never restates it) — the version *is* content;
the default-install set is not.

`nature: {structure, ownership}` in 4 of 23 specs (`artifacts`, `changes`, `procedures`,
`sources`) is **not** this concept: it describes how instances are stored and owned. Do not
fold the two together.

---

## 2. State today

### 2.1 Already independent — and guarded — for all 23 units, coNNtent included

| Mechanism | Evidence |
| --- | --- |
| Every unit publishes its own manifest: name, version, format, distribution URL | `iNNfo/specs/bluepriNNts/coNNtent/blueprint.json:1-6` |
| The unit contract is asserted for the real repo, unconditionally, over all 23 | `scripts/verify-inventory.test.js:383-446` (blueprint.json == spec frontmatter == catalog `adopted`; asserts 23) |
| A channel is a published directory and nothing else (no version, no tag) | `scripts/lib/blueprint-channels.js:60-66` (`official` = the published `iNNfo/specs/bluepriNNts`) |
| The client verifies the commit the publisher names by reading *that commit's* `blueprint.json` | `scripts/lib/blueprint-provenance.js:142-163` |
| The publisher half writes `versions.json` for **every** directory carrying a `blueprint.json`, manifest-independent | `scripts/release/blueprint-versions.js:171-193` |
| `install --blueprint <name>` resolves from catalog, then channels | `scripts/lib/skills-commands.js:1749-1776` |
| `status` enumerates manifest names **plus** recorded state **plus** anything installed on disk | `scripts/lib/skills-commands.js:1072-1078`, `:1635-1669` |
| `update` has a catalog pass over state + untracked + catalog, sourced from `versions.json` | `scripts/lib/skills-commands.js:2064-2081` |
| The console exporter already looks for coNNtent *outside* this repo | `scripts/export-console.mjs:62-90` (repo → sibling → `~/.agents/bluepriNNts/coNNtent/...`, `null` when absent) |

So coNNtent is already an autonomous, distributable unit in every sense the code enforces.

### 2.2 Not independent: one entry, and nothing keeps it honest

- `manifest/source.yaml:85-88` declares `coNNtent` beside the 8 core units → a plain
  `install`/`bootstrap` fetches it and projects its embedded skill
  (`skills-commands.js:842-849` → `:701-739`), which also runs `npm install` for that skill
  (`:507-533`; its deps are `gsap` and `hyperframes`).
- Published proof: `https://cognnitive.com/use/manifest.md` lists `coNNtent` as the **9th**
  entry under `blueprints:`, pinned to `blueprints-v0.110.5`, right after `blank`.
- The catalog disagrees: `iNNfo/specs/bluepriNNts/catalog.json:106-115` says
  `tier: "free"`, `embedded_skills: ["nn-conntent"]`. The published catalog says the same
  (`tier: free`; 8 core / 15 free of 23).
- The offline registry also says not-core: `iNNfo/packages/nn-core/src/schema/canonical-registry.ts`
  `CANONICAL_BLUEPRINTS` holds exactly those 8.

**Three declarations of one concept, zero guards tying them together**, plus two tests that
pin the literals instead of the rule:

- `scripts/blueprint-catalog.mjs:61-70` (`CORE_NAMES`, 8) → `:308` (`tier`).
- `manifest/source.yaml:50-88` (9 entries, hand-kept).
- `verify-inventory.test.js:186-211` asserts `source.yaml` declares **exactly the 9 Core
  bluepriNNts**, while `:220-229` asserts the catalog's core set is **8**. The drift is
  written into the gate as an expectation.

### 2.3 What it costs today

`iNNfo/specs/bluepriNNts/coNNtent/` is **279 files / 3.3 MB** — against `domaiNN` (2 files)
and `procedures` (6). Its embedded skill declares `WAVESPEED_API_KEY` as **required** and
`ffmpeg` as a binary (`iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/SKILL.md:10-24`).
A fresh bootstrap on a machine that will never make a video pays all of that.

### 2.4 Why it got there, and why that reason no longer holds

`e79cbb7ce` (2026-11-26) added the entry: *"coNNtent was the only shipped blueprint missing
from manifest/source.yaml, so update and status never saw it — which is how an episode ran
against a stale embedded skill."* That was true of the code at the time. It is **not** true
now: the provenance work (`collectBlueprintVerdicts`, `untrackedInstalledBlueprints`, the
`selectedCatalog` pass in `update`) makes `status` and `update` see an installed coNNtent
with no manifest entry at all. The commit fixed a real bug through the wrong layer, and the
layer it used no longer needs to carry that weight.

**This supersedes `openspec/analysis/2026-11-25-conntent-boundaries.md` §4**, which answered
"should coNNtent be in the manifest? **Yes**". Its decisive argument was *"`update` cannot
fix it, by construction. `cmdUpdate` iterates `parseManifest()` (`skills-manager.js:2299`)"*.
That code no longer exists. `skills-commands.js:2060-2082` now walks `state.blueprints` plus
the units found on disk, skips the ones the manifest already lists (`:2068`), and selects the
rest from their provenance. The analysis measured a tree that P1/P2 then replaced; the
recommendation did not survive the change. Do not re-add the entry on the strength of that
document without re-reading these lines.

Two mechanical facts that came out of the grill and are worth keeping:

- **The engine never names `coNNtent`.** Production files in `nn-mcp` + `nn-core` mentioning
  each blueprint: `changes` 20, `sources` 14, `procedures` 12, `artifacts` 8, `executions` 5,
  `sidecar` 3, `domaiNN` 2, `blank` 1, `coNNtent` **0**. Prose only — a hard gate would be
  brittle (`blank`'s single hit is the offline table itself).
- **`update` requires provenance, not a manifest pin.** A unit installed with no lock entry
  is selected (so it can gain one) and then skipped loudly with "no verifiable published
  version" (`:2073-2078`, `:2191-2195`). The `install --blueprint` path writes provenance
  (`:866-872`), so the on-demand route is complete.


### 2.5 One live defect that blocks the exit

`install --blueprint coNNtent` **refuses on a fresh machine today**:

- the published catalog carries `"release_tag": null` for coNNtent (verified at
  `https://cognnitive.com/innfo/blueprints/catalog.json`), because the unit's tree on `main`
  differs from `blueprints-v0.110.5` (`1de43f65` vs `81d79d96`);
- a null tag is only allowed to fall through to channels when the operator configured a
  source — explicit path, env var, or their own `~/.agents/channels.json`
  (`skills-commands.js:1773-1787`, behaviour pinned by `skills-manager.test.js:1641-1678`);
- the built-in `DEFAULT_CHANNELS` does not count as a configured source.

`changes` and `procedures` are in the same state, so this is not a coNNtent quirk. **The
manifest entry is currently the only reliable install path for coNNtent.** Removing it
before fixing this leaves a fresh user with no way to get the unit.

---

## 3. Packaging options and their cost

### A. Remove the entry, keep `CORE_NAMES` as the authority (smallest edit)

Delete `manifest/source.yaml:85-88`. The catalog already says `free`.

Touches: `verify-inventory.test.js:186-211` (literal 9 → equality against tier core);
`scripts/lib/tag-pin-freshness.js:30` (the regex demands a `source.yaml` touch for **every**
blueprint spec change, so every coNNtent edit would drag an unrelated manifest line — narrow
it to the bundled set, with its test).
Does not touch: `release-keys.js` (`manifest/source.yaml` stays a `blueprints` trigger —
`release-keys.js:24`), `assemble-manifest` (it renders what the file declares),
`install-smoke` (iterates `tier === 'core'`), the console, `nn-mcp`, the TestLab.
Leaves the duplication intact: the next person adds a unit to one list and not the other,
and no guard notices.

### B. Make `manifest/source.yaml` the only declaration, derive the rest (recommended)

`blueprint-catalog.mjs` reads the inventory instead of `CORE_NAMES`; `tier` becomes a
projection. `canonical-registry.ts` gets a test that its table equals the bundled set (it
already equals it — nothing to change in the data). One new guard: bundled set == tier core,
in `verify-inventory`.

Touches: `scripts/blueprint-catalog.mjs:57-70,308` (and its test's core expectations),
`scripts/verify-inventory.test.js:186-211` (replaces the literal with the equality),
`scripts/lib/tag-pin-freshness.js:30`, plus the doc comment that says "the Core bluepriNNts
that remain bundled" in two places. `manifest/source.yaml` loses nothing: its `version:`
overrides are already redundant with `blueprint.json` and are checked for agreement
(`scripts/manifest/generate-manifest.test.js:317-330`).

Cost: one script reads YAML where it used to read a constant, so the catalog generator gains
a dependency on `scripts/lib/yaml-parser.js`. Lane: light (no published contract moves), with
one heavy-ish consequence — the gate that today *pins the drift* becomes the gate that
*forbids* it.

### C. Move the flag into each unit's `blueprint.json`

Rejected: see §1. It also makes a published, third-party-writable file the authority over our
own default install, and `blueprint.json`'s four-field shape is asserted in P1 S1 as exact.

### D. Extract coNNtent into its own repository

A different question with a much larger price, because coNNtent is not only installed — it is
**built** here: `scripts/build-core-mirrors.mjs` generates `nn-conntent/scripts/lib/nn-core.generated.cjs`
from `scripts/core-mirrors/coNNtent.ts`; `scripts/verify.js:497-506` runs
`build-field-registry.mjs --check` as an unconditional gate step; `scripts/skill-package-paths.json`,
`scripts/lib/freshness-guards.js:56-63`, `scripts/generate-video-parameters-doc.mjs` and roughly
thirty test files read the unit from this tree. The exporter is the only piece already written
for a repo-less coNNtent (`export-console.mjs:62-90`). This is a project, not an edit.

---

## 4. Recommendation

**Option B, on the same diff that deletes `manifest/source.yaml:85-88` — after §2.5 is fixed.**

Order matters and is not negotiable:

1. Let the built-in official channel satisfy the "somebody configured a source" condition
   (`skills-commands.js:1778-1787`), or make the published catalog carry a `release_tag` for
   a unit whose tree is newer than the last tag. Without one of the two, removing the entry
   removes the only install path.
2. Replace the literal-9 assertion with `bundled set == catalog tier core`.
3. Delete the entry.
4. Narrow `tag-pin-freshness` to the bundled set, so a coNNtent spec edit is governed by its
   own `blueprint.json` bump instead of a manifest line it no longer has.

Net effect: `bootstrap` stops shipping 279 files and an npm install of a video toolchain to
every user; coNNtent keeps working exactly as it does for the other 15 verticals; the
existing installs keep being reported by `status` and updated by `update` (state + on-disk
enumeration, §2.1); and the drift becomes unrepresentable.

**The condition that flips this:** if the intent is "coNNtent must not live in this
repository", option B is a prerequisite, not the answer, and the decision becomes option D
with the ten couplings above. If instead the intent is only "coNNtent must not be installed
by default", B is complete and D is a separate, later question.

**Second condition:** if a future vertical needs to be in the default install *and* resolvable
offline, "core" must keep meaning "bundled **and** in `canonical-registry.ts`". Today only
`blank` has that property for a hard reason (offline `init` and parent-chain resolution);
coNNtent never did.

---

## 5. What to decide before writing a line

1. **Out of the bundle, or out of the repository?** These are different work (B vs D) and the
   phrase supports both. Everything below depends on the answer.
2. **Who owns the declaration?** Distribution policy (`manifest/source.yaml`) or the unit
   (`blueprint.json`)? Pick one. Do not add a field to `blueprint.json` while `CORE_NAMES`
   still decides.
3. **Is `install --blueprint <name>` the only path for verticals?** If yes, the channel
   fallback fix in §2.5 is mandatory, and `nn` should be able to tell a user what the catalog
   offers — today the discovery story is "read catalog.json".
4. **Does "core" keep meaning "always resolvable offline"?** If yes, the offline table is part
   of the definition and its guard must exist; if no, `canonical-registry.ts` becomes a cache
   and `blank`'s exception needs a different justification.

---

## Evidence index

- `manifest/source.yaml:50-88` (9 entries), `:85-88` (coNNtent)
- `iNNfo/specs/bluepriNNts/catalog.json:106-115` (`tier: free`, `embedded_skills`)
- `scripts/blueprint-catalog.mjs:57-70` (`CORE_NAMES`), `:144-151` (per-unit tag resolver), `:308` (tier)
- `scripts/lib/skills-commands.js:507-533` (npm install), `:701-739` (embedded skill projection),
  `:842-849` (projection on install), `:1072-1078` (status enumeration), `:1635-1669` (on-disk units),
  `:1749-1776` (install by name), `:1773-1787` (null-tag refusal), `:2064-2081` (update catalog pass)
- `scripts/lib/blueprint-channels.js:60-66`, `scripts/lib/blueprint-provenance.js:142-163`
- `scripts/release/blueprint-versions.js:171-193`, `scripts/release/release-keys.js:18-33`
- `scripts/verify.js:497-506` (field registry gate), `:508-530` (inventory guard)
- `scripts/verify-inventory.test.js:186-211` (literal 9), `:220-229` (core set 8), `:383-446` (all 23 units)
- `scripts/lib/tag-pin-freshness.js:29-30`, `scripts/export-console.mjs:62-90`
- `iNNfo/packages/nn-core/src/schema/canonical-registry.ts` (`CANONICAL_BLUEPRINTS`, 8 names)
- `iNNfo/specs/bluepriNNts/coNNtent/skills/nn-conntent/SKILL.md:10-24` (required credential)
- `e79cbb7ce` (2026-11-26, the commit that added the entry), `openspec/backlog_NN.md:102-110`
- Live: `https://cognnitive.com/use/manifest.md` (9 blueprints), `https://cognnitive.com/innfo/blueprints/catalog.json` (8 core / 15 free, `coNNtent.release_tag: null`)
