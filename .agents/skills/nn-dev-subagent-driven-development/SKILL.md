---
name: nn-dev-subagent-driven-development
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers, extracted from Superpowers' subagent-driven-development. Executes an implementation plan task by task with a fresh implementer subagent and a spec+quality review after each, then one whole-branch review. Bounded, ledger-backed, precedence-aware. Trigger: run plan with subagents, task-by-task implementation, subagent per task, review each task.
precedence: nn-dev-development > nn-dev-orchestrator > this skill > Superpowers
---

# nn-dev-subagent-driven-development

Derived from [Superpowers](https://github.com/obra/superpowers) `subagent-driven-development`
(MIT). Kept: fresh subagent per task, two-verdict task review, ledger, fix loop, final review.

## Precedence (hard invariants)

1. **Worktree**: `nn-dev-development` creates it. This skill never creates one.
2. **Backlog**: `nn-dev-backlog` decides *what* and *in what order*. This skill never edits it.
3. **Merge**: only `nn-dev-orchestrator` merges. This skill ends at "branch ready for the
   human or the orchestrator".
4. **No primary-tree writes**: the primary-checkout guards are absolute.
5. **Rulings, not stalls**: decide and ledger; stop only for irreversible, destructive,
   security-sensitive, or outside-worktree side effects.

## Setup

- Confirm a session worktree exists (`nn-dev-development`). If you are on `main`, stop.
- Ledger: `.superpowers/sdd/<feature>/progress.md`, local scratch (git-ignored; not part of
  the PR). First line: `# SDD ledger — plan: <plan file path>`.
- Read the plan once and the linked backlog entry. Note its Global Constraints.
- Pre-flight scan: one table row per task pair sharing a file or interface, and one
  row per task checking its own text against itself. Rule every conflict in the ledger
  before Task 1.

## Model etiquette (cost control)

- Specify the model explicitly on every dispatch.
- Transcription-grade task (plan carries complete code) → cheapest tier.
- Integration/judgment → mid tier. Architecture or the final whole-branch review → top tier.
- Reviewers at least mid tier; scoped re-reviews cheap-to-mid.
- Never dispatch two implementers in parallel.

## Task loop

1. Record `BASE=$(git rev-parse HEAD)`.
2. Extract the task text to `briefs/task-N-brief.md`. The dispatch carries only:
   one line of context, the brief path, interfaces from earlier tasks, ambiguity
   resolutions, and the report path. **Never** paste the whole plan or prior history.
3. Implementer writes `reports/task-N-report.md`, returns status
   (`DONE|DONE_WITH_CONCERNS|BLOCKED|NEEDS_CONTEXT`), commits, one-line test summary.
4. Build the review package: `git log --oneline BASE..HEAD`, `git diff --stat BASE..HEAD`,
   `git diff -U10 BASE..HEAD` into one file (never `HEAD~1`).
5. Task reviewer reads brief + report + diff file, returns **Spec compliance** and
   **Task quality** verdicts. Never skips a verdict. Never pre-judges findings.
6. Fix loop: max 5 rounds (1-3 resume the same implementer, 4-5 a fresh one, one tier up).
   Each round: fix, covering tests re-run, fix report appended, one scoped re-review.
   At the cap, adjudicate each open finding and ledger the ruling.
   `nn-dev-scoped-re-review` owns the re-review contract.
7. Ledger line: `Task N: complete (commits a..b, review clean)`.

## Simulated RED is a defect

If an implementer reports a RED whose failure is a missing import, a renamed path, or a
linker error that aborted the file, that is not evidence a test can pass: it is a defect
to flag in the review, not rigour. The same applies to a task whose implementation
already existed when it started. Either the plan or the branch is wrong; report it.

## Final review

`git merge-base origin/main HEAD`..HEAD into one package; dispatch on the top model with
`nn-dev-code-review-request`'s reviewer template. One fix wave (single fix subagent), one
scoped re-review. No second wave: residual load-bearing findings go to the human.

## Report to the human

When done, hand back: the rulings list (every `Ruling:` line, with cost-if-wrong), the
branch name, the final review verdict, and the backlog entry id. **Do not merge.**
