---
name: nn-dev-code-review-request
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers, extracted from Superpowers' requesting-code-review. Dispatches a focused code-review subagent with precisely crafted context over a frozen commit range, returns strengths and Critical/Important/Minor findings with file:line. Read-only; never fixes. Trigger: request review, code review before merge, reviewer subagent, review this diff.
---

# nn-dev-code-review-request

Derived from [Superpowers](https://github.com/obra/superpowers) `requesting-code-review` (MIT).

## Role split

- **`nn-dev-multimodel-review`** is the deep, multi-model, gated review of a whole
  component, with an approval gate and a cost estimate. Use it before a risky change.
- **This skill** is the cheap, single-reviewer scoped review of a commit range: after a
  task, before a merge, or when a fix needs checking. It does not replace the multi-model
  review, and it never merges anything.

## When

Mandatory after each task in `nn-dev-subagent-driven-development` and before merging a
branch. Valuable when stuck, before a refactor (baseline), or after a complex bug fix.

## How

1. Freeze the range: `BASE` = the commit before the change (or `git merge-base origin/main HEAD`),
   `HEAD` = current. Never `HEAD~1`; it silently drops extra commits.
2. Build one diff package: `git log --oneline BASE..HEAD`, `git diff --stat BASE..HEAD`,
   `git diff -U10 BASE..HEAD`. The package never enters the controller's context.
3. Dispatch a general-purpose reviewer with the template in `reviewer-prompt.md`:
   description, requirements (plan path or task text), BASE, HEAD, diff package path.
4. Act: Critical fixed at once; Important fixed before proceeding; Minor recorded for the
   final review. Wrong findings are pushed back with reasoning and evidence.

## Rules

- Read-only review: the reviewer never mutates the tree, index, HEAD, or branch.
- The reviewer never dispatches subagents and never spawns a second opinion.
- Never skip a review because the diff "looks simple".
- The reviewer's approval is information, never authority to merge (that is
  `nn-dev-orchestrator`).

## Red flags

Skipping review on "simple" changes; ignoring Critical findings; merging with open
Important findings; arguing with valid feedback instead of fixing it.
