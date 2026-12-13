---
name: nn-dev-backlog
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Audits the three work registers (OpenSpec changes, open GitHub issues, the backlog document), verifies each entry against current code, finds overlaps, proposes the right home for each entry, and plans implementation in batches by effort, risk and value. Trigger: audit backlog, backlog review, triage ideas, backlog migration, plan batches, capture idea.
---

# nn-dev-backlog Skill (Backlog Audit & Batch Planning)

## Overview

`nn-dev-backlog` keeps the cogNNitive work registers honest. It exists because the old
`openspec/backlog.md` grew to ~1100 lines and was pruned by hand six times.

It is **agent-agnostic**: it names no tool of any specific AI agent. Where a step needs a
capability (read files, run a command, delegate), use whatever your agent offers.

Maintainer-only: not under `skills/`, not registered in `manifest/source.yaml`.
Sibling of `nn-dev-development` and `nn-dev-issue-tracking`.
Scope: `cogNNitive`, `cogNNitive-web`, `cogNNitive_blueprints` and the real domaiNNs
in `_bluepriNNts` when accessible. Include their relevant open issues in a full audit.
Keep the owning repository and package or domaiNN explicit; an extracted distribution
copy is not necessarily the authoring source. Verify ownership and propagation before
moving or filing work. If a repository is inaccessible, name it as a coverage gap.

Read first: `nn-dev-development` (session isolation §1, change lanes §2) and
`nn-dev-issue-tracking` (it owns every GitHub issue mutation).

---

## Greeting Protocol (MANDATORY)

When loaded, print as the very first line, once per conversation:

```
🗂️ You're using skill: nn-dev-backlog (🗂️)
```

---

## 1. The registers

| Register | Where | Holds |
|----------|-------|-------|
| **Changes** | `openspec/changes/` (excluding `archive/`) | Heavy-lane work with a proposal |
| **Issues** | The owning repo's GitHub tracker | Defects and work scoped to core, a package, or a domaiNN |
| **Backlog** | `openspec/backlog_NN.md` | Ideas and triaged items not yet started |

`backlog_NN.md` is a kNNowledge document structured by the private bluepriNNt
[`blueprint/spec_NN.md`](blueprint/spec_NN.md) (`parent_spec.url` is the repo-relative path
`.agents/skills/nn-dev-backlog/blueprint/spec_NN.md`). The blueprint is private: it is **not**
distributed and must stay outside `iNNfo/specs/bluepriNNts/` (that tree is covered by the
template inventory guard).

The document has three zones:

1. **Inbox** — `Idea` elements: one line of text plus a `captured` date. Nothing else.
2. **Triaged** — `Item` elements with `value` (L/M/H), `effort` (S/M/L), `risk` (L/M/H),
   `status`, `lane`, `verdict`, `evidence`, `merged_from`, `done_when`, optional `ref`/`batch`.
3. **Batches** — `Batch` elements: the **approved** plan (order, lane, items, risk, state).

There is no Now/Next/Later: batches already encode order.

---

## 2. Capture (any time, no ceremony)

Adding an idea is one line in the Inbox. No scoring, no analysis, no audit.

- It needs a write, so it needs a session worktree (`nn-dev-development` §1). Every write
  session already has one; add the line there and let it travel with the session's commit.
- From a read-only conversation in the primary checkout, start a worktree solely for the line.
- Never triage while capturing.

---

## 3. Phase 1 — Audit (read-only)

On demand. A status request may be incremental: inspect new or changed entries and
affected code since the last review. A full audit covers every open entry. Record the
reviewed commit and scope; say explicitly when the review is partial.

### 3a. Inventory
When available, run `node scripts/version-parity.mjs --no-fetch` from the local
`_bluepriNNts` checkout once at the start. Report the checked refs and discrepancies;
do not block backlog triage or update installations automatically. This compares core
components, not all independently published packages. Check their own versions and
issues separately when relevant; stale local refs or missing access limit the result.

Inventory open changes, issues, Inbox ideas and open Items in scope. For a full audit,
include each of them; report anything blocked or not checked and the next useful step.

### 3b. Verify against current code
Give every entry exactly one verdict:

| Verdict | Requirement |
|---------|-------------|
| **current** | The symptom or gap is still reproducible. Cite `file:line`, a test, or a commit. |
| **obsolete** | Already fixed or shipped, or superseded. Cite `file:line`, a test, or the commit/PR. |
| **unverifiable** | Evidence is incomplete, the owner is unavailable, or a proposed outcome needs a decision. State what remains to check. |

Rules: no verdict without a citation except `unverifiable`; verify against code, **never**
against the title or the entry's own status text; never retire by default; do not map a
reference to a plausible-looking path when the path does not exist. A reasoning shortcut
("sounds fixed") is not evidence.
For a product defect, code that resembles the reported cause is an indication, not a
reproduction. Verify each claim separately; mark unresolved parts unverifiable. A design
idea can be current when a cited missing capability is established without inventing
demand for it.

### 3c. Overlaps
Find entries describing the same functionality, defect or code area, across registers
(a change and an issue, two items, an item and an issue). Propose one consolidated entry and
list what it absorbs in `merged_from` or link the canonical issue. Keep unique scope and
reopening conditions. Show evidence of overlap, not just similar titles.

### 3d. Placement
Propose the best home for each entry on this ladder (least to most ceremony):

1. **Idea** — one line, unevaluated.
2. **Item** — described, scored, not scheduled.
3. **Issue** — reproducible defect, or small light-lane work (one module, no public contract).
4. **Change** — heavy lane only: public contract, stored-data or on-disk migration,
   security, or major version (`nn-dev-development` §2).

Two conversions to look for: **demotion** (an open change without enough substance or
description becomes an issue or item) and **promotion** (an item with clear scope and high
risk becomes a change). Proposals only; never applied in this phase.

### 3e. Batch plan
Score each surviving item (value, effort, risk) and group into batches:

- Group for approval by purpose: confirmed defects, suspected defects to investigate,
  high-value low-effort improvements, optional improvements, and deferred ideas. Do not
  promise a category contains work without evidence. Keep owners and readiness visible.
- Low risk, high value, low effort first.
- Isolate each high-risk change and its necessary verification; do not combine independent
  high-risk changes. Run those batches in series.
- Risk means risk to the continuity of the code: public contracts, distributed bundles,
  release artifacts, anything CI cannot catch before `main`.
- Heavy-lane items are marked `heavy` and get one OpenSpec delta first (`nn-dev-development` §2).
- Respect the review budget: if a batch would exceed ~400 changed lines, split it
  (`chained-pr`, `work-unit-commits`).

### 3f. Report
Summarize each entry in scope with its verdict, evidence or missing check, canonical
record and next action. Include proposed batches only when planning was requested.
Keep the current decision and concise evidence in the owning record; use a separate
dated report only when the detail is useful. Do not accumulate audit logs in the inbox.
After an analysis, ask whether the user wants a batch plan unless they already requested
one. After presenting a plan, ask which batches they want implemented unless the user
already specified the scope. A plan alone does not authorize implementation.

---

## 4. Applying the request

An audit request alone is read-only. An explicit request to update or triage authorizes
the corresponding metadata and backlog edits. Respect any narrower user instruction.
Close, transfer, retire or consolidate only when authorized and supported by evidence;
if the intended outcome is ambiguous, present the concrete choices. Never infer that a
missing check passed. Re-read changed issue state and labels after mutations.

---

## 5. Apply the requested changes

### 5a. Write the registers
In a session worktree: write the authorized items, retirements and the **Batches** zone into
`openspec/backlog_NN.md`, and validate it against the blueprint (see §7). Issue changes
(close, create, transfer, comment) follow `nn-dev-issue-tracking`; this skill proposes them
and delegates the mutation.

### 5b. Delegate each batch
This skill **does not implement batches**. For each batch the maintainer wants to run, emit
a self-contained text brief (the receiving session starts with no memory) and stop:

```markdown
# Batch <id> — <short title>

**Lane:** light | heavy (heavy: write its OpenSpec delta first, per `nn-dev-development` §2)
**Items:** <ids + one-line summary each, verified current as of <commit sha>>
**Done when:** <observable criteria per item, copied from the backlog>
**Area:** <files/modules expected to change; files NOT to touch>
**Risk:** <L/M/H + what could break>

## Rules
- Start in an isolated session worktree (`node scripts/nn-session.mjs start --id <id>`);
  never write to the primary checkout.
- One commit per work unit; PR to `main` (merge commit, not squash), per `nn-dev-development`
  §4. **Do not merge the PR** — with `nn-dev-orchestrator` active, merges happen there.
  Report the PR number and its full 40-character head SHA, then stop.
- Verify with `node scripts/verify.js --only=<suite>` before pushing.
- Retire this batch's items in `openspec/backlog_NN.md` **in the same PR** as the code.
- If an item is obsolete or larger than described, STOP and report. Do not widen scope.

## Report back
PR link; items done / skipped (with reason); anything left for the backlog.
```

An item without `done_when` is not briefed: send it back to refinement. The brief is a plain
text file or message — the maintainer hands it to any agent. If the current agent can start
a session on its own, that is a convenience, never a requirement of this skill.

### 5c. No long-lived planner
The planning session does not stay open. Each implementation session retires its own items
in its own PR; the next audit (§3) repairs anything left behind.

---

## 6. Existing backlog

`openspec/backlog_NN.md` is already the active register. Historical migrations live in
Git; do not recreate or migrate `openspec/backlog.md`.

---

## 7. Validating the document

`parent_spec.url` is resolved relative to the **repo root** (the worktree root when you
write from a session). Call the nn-mcp `validate_knowledge` tool with `id: backlog` and
the worktree as the domain root (the current MCP parameter is `domain`, not `root`).
Check the tool's current schema. Three traps:

- The id is the file stem without `_NN`. Passing the path fails with `MODEL_ADDRESSED_BY_PATH`.
- A domain root of `openspec/` fails with `PARENT_RESOLUTION_FAILED`, because the repo-relative
  `parent_spec.url` is then looked up under `openspec/`.
- The `UNFROZEN_MODEL` warning is expected: the document has no frozen slugs.

Passing the whole document as `content` with the repo root also works, but is heavy for a
document of this size. If validation reports `BLUEPRINT_NOT_HYDRATED`, copy the backlog
and private blueprint at the same relative paths into an ignored disposable domain, and
copy `iNNfo/specs/iNNfo_V_0-5-0_NN.md` and `defiNNition_V_0-1-0_NN.md` into its `specs/`.
Validate that copy. Report the exact error if still blocked; never hydrate the primary
checkout for this check.

---

## Core Rules

1. **Audit before action** — follow the user's requested scope and authorization (§4).
2. **Cited evidence or no verdict** — `unverifiable` is a valid answer; guessing is not.
3. **Never retire by default** — when unsure, the maintainer decides.
4. **Capture is one line** — no scoring or analysis at capture time.
5. **Delegate, do not implement** — batches run as briefs in their own sessions.
6. **High-risk changes run alone** — include the checks needed to ship the change safely.
7. **Backlog changes travel with the code** — the implementing PR retires its items.
8. **GitHub mutations go through `nn-dev-issue-tracking`.**
9. **Stay agent-agnostic** — name no tool of a specific agent.
10. **Keep the blueprint private** — never under `iNNfo/specs/bluepriNNts/`.
