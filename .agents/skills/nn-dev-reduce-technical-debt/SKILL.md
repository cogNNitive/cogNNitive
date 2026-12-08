---
name: nn-dev-reduce-technical-debt
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Scans the code for temporal technical debt - code written for a repo state that no longer exists - and for backwards-compatibility or old-version support that complicates the code without serving current users. Classifies every candidate as Debt, Tolerance, Detector or Feature, demands evidence that it stopped earning its place, and emits a prioritised report. Read-only; never applies changes. Trigger: reduce technical debt, technical debt audit, find stale code, remove backwards compat, legacy code audit, what can we delete, deuda tecnica, codigo obsoleto, retrocompatibilidad.
---

# nn-dev-reduce-technical-debt

Finds the debt that only a reader of history can see: code that was correct when it was
written, still compiles, has tests, and no longer earns its place because the repo moved.

Maintainer-only; sibling of `nn-dev-development`, `nn-dev-backlog` and
`nn-dev-multimodel-review`. Read-only: this skill produces a report and never edits code.
Agent-agnostic: where a step needs a capability, use whatever your agent offers.

Read first, because they already hold the ruling this skill applies:

- `openspec/decisions/legacy-format-tolerance-stays-inline.md` (the four-class split)
- `openspec/decisions/keep-published-paths-frozen.md` (a frozen path is not debt)

## Greeting (once per conversation)

```
🧹 You're using skill: nn-dev-reduce-technical-debt (🧹)
```

## 1. What this skill is, and what it is not

**Technical debt** has two meanings and conflating them is what makes these audits useless:

| Meaning | Example | Who finds it |
|---|---|---|
| **Context-free debt** | duplicated logic, a 400-line function, a magic number | a linter, a reviewer, any code-review skill |
| **Temporal debt** | code whose reason for existing expired | **this skill** |

This skill only hunts the second kind. A linter already reports the first, and reporting it
again buries the findings that matter. Every candidate must answer one question in writing:

> **What made sense when, and what changed since?**

If that sentence cannot be completed with a date, a commit, a version or a vanished
consumer, the candidate is not temporal debt and is dropped from the report.

## 2. The four classes (MANDATORY classification)

Every candidate lands in exactly one class. This split is not invented here: it is the
accepted ruling in `legacy-format-tolerance-stays-inline.md`, and it exists because "looks
like compatibility" and "is compatibility" are different code.

### Debt — delete it

Code nobody needs. No consumer reads it, no document produces it, no test defends any
observable behaviour through it. It survives only because deleting it felt risky.

Typical shapes:

- a parameter every caller omits or passes only `undefined`;
- a fallback branch whose "old" input nothing emits any more;
- a re-export kept "in case someone imports it" with zero importers;
- a no-op option documented but never read;
- a migration that migrates a state file no installer can still write.

### Tolerance — it stays, and it must pay four taxes

It reads a form that still exists outside the code: a published document, a recorded
citation, a pinned artifact. Deleting it breaks real data that can never be migrated.

A tolerance is legitimate only with all four:

1. the **document class** it serves, named, with a real example path;
2. a **test that pins it**;
3. a **diagnostic code** reporting its use;
4. a **version bump** when it changes canonical output.

Missing any of the four is not Tolerance. It is either a Debt with an unfinished removal,
or a Detector that forgot its diagnostic.

### Detector — it is a product feature

It refuses a removed shape and names the repair. Deleting it lets broken documents through
silently. It looks like backwards compatibility and is the opposite: it is how the product
rejects the old format *loudly*.

Test to tell it from Debt: remove it, and does a legacy document now **pass** that should
**fail**? If yes, it is a Detector.

### Feature — it is current behaviour wearing a compat costume

Code on the current entrypoint that happens to accept a permissive input. Nothing expired;
it was never compatibility. Examples in this repo: bare-operation synthesis in
`apply-change.ts`; aliases that are the documented public contract.

## 3. Scan: where temporal debt actually hides

Run these probes from the repo root of your worktree. They are starting points, not a
checklist to complete mechanically: the value is in reading what they surface.

### 3a. Vocabulary that expired

Every rename in this repo (FORMAT→iNNfo, model→knowledge, template/app→bluepriNNt,
`upgrade-available`→`update-available`, the nn- prefix move) left tokens behind. Search the
retired token and ask of each hit: is this reading old data (Tolerance), refusing old data
(Detector), or just an old name that nothing emits (Debt)?

```powershell
git grep -nE "DEPRECATED|deprecated|legacy|Legacy" -- "iNNfo/packages/*/src/**/*.ts"
```

Cross-check against the authority: `iNNfo/specs/vocabulary.json` lists every canonical term
and its `Deprecated Aliases`. An alias that is listed there **and** has a live detector is
legitimate. An alias that appears in code but in no spec is orphan debt.

### 3b. Fallback chains

A fallback chain is the highest-yield shape, because each link was added when a producer
still emitted the old key.

```powershell
git grep -nE "\?\? \w+\.|\|\| \w+_\w+|if \(!?\w+\.\w+ && \w+\.\w+\)" -- "iNNfo/packages/*/src/**/*.ts"
```

For each chain, find the producer. If nothing in the repo, the specs or the published
artifacts emits the first link, the whole chain collapses to one branch.

### 3c. The historical test: bisect by reason, not by date

File age is not evidence. What is evidence is that the **reason** disappeared. Use
`git log -S` to find when the code and its reason entered, and `git log` on the producer
side to see when the producer left:

```powershell
git log -S "<symbol or string>" --oneline -- <path>
git log --oneline -20 -- <path that should emit the old form>
```

A candidate is proven when you can name the commit that removed the last producer. A
candidate is refuted when the producer is still there. Both are results; only the first
is debt.

### 3d. Frozen and published surfaces (frequent false positives)

Check before flagging anything that looks like "we still support the old location":

- `iNNfo/specs`, `skills`, `manifest`, `docs` are **frozen paths**; see
  `keep-published-paths-frozen.md`. Appearance of old support there is the contract.
- Retired templates resolve through the catalog frozen set, not by deletion.
- Published specs are write-once. A document published before a rename can never be
  migrated, which is precisely why its Tolerance exists.

### 3e. Test-only survivors

Exports used only by tests, fixtures named after removed features, and assertions that
pin a shape no document uses. A test defending dead code is not a safety net; it is the
lock on the door. Read the fixture it guards before proposing removal.

## 4. Evidence rule (blocking)

A finding without evidence does not enter the report. Each one needs:

| Field | Requirement |
|---|---|
| **Class** | Debt / Tolerance / Detector / Feature |
| **Where** | `path:line` |
| **Expired because** | the commit, version or vanished consumer that removed the reason |
| **Proof** | the command and its output that demonstrates no live consumer, or the document class that does |
| **Blast radius** | who breaks if this is wrong: published data, recorded citations, pinned artifacts, public contract, nobody |
| **Lane** | light, or heavy (public contract, stored data, security, major bump) |

### 4a. Verify against `origin/main`, never the checkout you remember

The failure mode that has burned this repo: an audit ran on a checkout 349 commits behind
and reported items already fixed. Before reporting anything:

```powershell
git fetch origin
git log origin/main --oneline -20
git grep <symbol> origin/main -- <path>
```

Report the commit you verified against in the report header.

### 4b. The live-consumer check

The most common wrong claim is "nothing uses this". Prove it three ways before writing it:

1. `git grep` for the symbol across the whole repo, including specs, docs and fixtures;
2. the build and typecheck still pass without it (reason about it, do not assume);
3. no **published** artifact and no **recorded citation** depends on the form (this is the
   hard case; citations inside variations are evidence, not content).

Keep-list is a valid outcome. `code-audit-2026-11-28.md` L7 kept five items because live
consumers existed. A report that deletes nothing but proves five things must stay is a
success, not a failure.

## 5. Backwards compatibility: the question that decides it

For every compatibility-shaped candidate, answer both, in order:

1. **Does anything outside this repo still produce or consume this form?** A published
   document, an installed skill, a pinned artifact, a URL in the manifest, a released tag.
   If no, it is not compatibility and the whole rationale collapses.
2. **If yes, is the support carrying value for a CURRENT user?** The maintainer is the
   only consumer of this project (recorded in the prefix-rename decision). Compatibility
   that protects users who do not exist is cost with no benefit, and the maintainer has
   said so repeatedly: correct it and migrate, do not preserve.

Only "yes and yes" earns Tolerance. Everything else is a removal, at the lane its blast
radius demands.

## 6. Output: the report

Write to `temp/analysis/tech-debt-<YYYY-MM-DD>.md` (gitignored scratch) and print the
summary in the conversation. Never write the report into a tracked path without being
asked; never convert it into issues here (that is `nn-dev-issue-tracking`'s job).

Header: verified against `<sha>`, date, scope scanned, files/probes run.

Then, grouped by class and ordered by value over risk:

```
### D1 — <short title>            [Debt]        lane: light    value: M  risk: L
Where:     path/to/file.ts:120-138
Expired:   <commit abc1234> removed the last producer of `oldKey`
Proof:     git grep oldKey origin/main  ->  only this file
Delete:    <the exact diff shape, in prose>
Breaks:    nothing found (checked specs, docs, fixtures, published artifacts)
```

For a Tolerance that stays, the same shape with the four taxes named and the missing ones
marked, so an unfinished removal becomes visible rather than invisible.

Close with three bounded lists:

- **Remove now** — light-lane, proven, no live consumer; batchable into one PR per area;
- **Remove with a plan** — needs a migration or a heavy lane; name the delta spec;
- **Keep, and here is why** — the keep-list from §4b, so the next audit does not re-litigate
  it. This list is the most valuable part of the report.

## 7. Hard rules

- **Read-only.** This skill never edits source. The report is the deliverable. Applying it
  is a normal light- or heavy-lane change under `nn-dev-development`.
- **One class per finding.** A finding that needs two classes is two findings.
- **No temporal claim without a date, commit, version or vanished consumer.**
- **Never flag a frozen path, a published write-once document, a detector, or the current
  MCP entrypoint as debt.** Read §2 before writing a single finding.
- **Verify on `origin/main`.** An audit against a stale checkout is worse than no audit.
- **The keep-list is mandatory.** An audit that only accumulates deletions has not understood
  the code; it has only read it.
- **Batch by area, cap the PR at 3-5 items.** Same rule as `nn-dev-development` §3: one
  thread, one area.
