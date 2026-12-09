## What

`ProcedureGraph` exposes the loops it already detects, and the Test Lab gains one probe document per topology case.

## Why

`procedureGraph` computed back edges inside `findCycles` only to decide which step is the start, then discarded them. No consumer could tell a loop from a forward edge, so a reader that draws the graph had to either drop the loops or invent them from the prose.

## How

- `findCycles`' analysis is now part of the public shape as `backEdges: string[]`, keyed `from>to`.
- Additive: a procedure with no loop reports `[]`, which the existing Test Lab procedures confirm.

## The probes

Seven documents, one per case, because the engine reads **one document as one procedure** (bundling them produced a false `MULTIPLE_STARTS`):

| Document | Back edges | Case |
|---|---|---|
| `cycle_retry` | 1 | a decision whose failure edge returns to an earlier task |
| `multi_target_back` | 1 | a `next::[a,b,c]` whose third target sits above the decision |
| `order_mismatch` | 0 | a step that skips the row below it, so two edges cross |
| `mesh` | 1 | four lanes, two joins, and a join that loops into its own input |
| `nested_call` | 0 | a `call::` relation that is not an edge |
| `degenerate` | 1 | steps with no prose, no decision question, almost nothing |
| `single` | 0 | one step and no edges |

Four runs sit beside them, one per state. `TOPOLOGY.md` records what each proves.

## A rule the fixtures discovered

A loop is legal only when some step on it **branches** and its successor carries a `condition::`. `degenerate` failed that on its first draft: `bare-terminal` had a single `next`, so no step on the cycle also branched. The engine reported `CYCLE`, and the fixture was fixed. That is the value of having the probes.

## Verification

The worktree has no `node_modules`, so the probes were validated by running the real parser over each document with `tsx`:

- 7 documents, 0 diagnostics, 3 back edges found where expected
- `TestLab_review_procedures_NN.md` still reports `backEdges: []` and 0 errors (no regression)

**The vitest suite itself has not run locally** in this checkout (`@vitest/utils/helpers` and `@types/node` are missing from the install). CI is what gates this change.
