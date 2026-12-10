---
name: nn-dev-writing-plans
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers, extracted from Superpowers' writing-plans. Turns a spec or a backlog entry into an implementation plan of independently testable tasks with exact files, interfaces, named tests and verification commands. Plans live in the session worktree, never in the backlog. Trigger: write plan, break down a spec, plan implementation tasks, task breakdown before coding.
precedence: nn-dev-backlog > nn-dev-development > this skill
---

# nn-dev-writing-plans

Derived from [Superpowers](https://github.com/obra/superpowers) `writing-plans` (MIT).

## Precedence

- The **backlog entry** is the source of requirements. This skill never creates, closes,
  or reprioritises backlog entries; it links to one.
- Write the plan in the **session worktree** at `openspec/plans/YYYY-MM-DD-<feature>.md`.
  It is the change artifact; the backlog keeps only the link.
- The plan argues from the spec; when they conflict, the spec wins and the conflict
  becomes a `Ruling:` line.

## Audience

Write for an engineer who has this codebase's idioms but not this feature and not your
conversation. They can write idiomatic code once they know the exact interface and the
exact test. What they cannot know is what you decided: files, names, signatures, values,
and the tests that prove each task.

**Write decisions, not transcripts.** The implementer's judgement is part of the process:
a plan that hands over finished test bodies turns the implementer into a transcription
service and the review into a diff check. State the file, the exported name, the input
and output shape, the values the spec pins, and **the name and intent of each test**.
Never paste the test source. When the test's exact form genuinely is the requirement
(a byte-level format, a copy the spec fixes verbatim), say so in the step and quote only
that fragment.

## Structure

1. **Header**: Goal (one sentence), Architecture (2-3), Tech Stack, Spec path,
   **Global Constraints** (exact values copied verbatim), **Review Focus** (the input
   classes the spec implies but no task tests, most likely first).
2. **File map**: which files are created or modified and their single responsibility.
   Follow existing patterns; do not restructure beyond the feature.
3. **Tasks**: each task is the smallest unit with its own test cycle and independently
   testable deliverable. Fold setup and docs into the task that needs them.
   Each task has **Files** (exact paths, with line ranges for existing files) and
   **Interfaces** (Consumes / Produces, exact signatures).
4. **Steps** inside a task: one action per step, each with a checkable result —
   **name the test and state the behaviour it pins → run it and confirm it fails for the
   expected reason → implement → run it and confirm it passes → commit**. Test steps
   carry the test name, its assertions and the spec's exact values **in prose**. Code
   steps carry the signature, not the body (a body only when the signature and tests do
   not determine it).

## No simulated RED

Every task that adds behaviour starts from an observed failing test on code that does not
exist yet. A test written after the implementation is not TDD, and a "RED" produced by
renaming an import in a copy of the test is a simulation, not evidence. If the code the
task describes already exists, either the task is wrong or the branch already contains
it: stop and report, do not manufacture a failure. `nn-dev-test-driven` owns the full
rule and the report contract.

## Self-review before handing over

1. Every spec requirement maps to a task (list gaps).
2. Every step lets the writer do exactly one reasonable thing; no step decides nothing
   ("TBD", "handle edge cases", "add appropriate validation").
3. Types, names and signatures match across tasks (`clearLayers` vs `clearFullLayers`).
4. Every Review Focus line is pinned by a test in the task that owns the code.
5. The plan is not longer than the spec it implements. If it quotes code bodies, replace
   them with signatures and named tests.

Fix inline and move on. No re-review needed.

## Handoff

Present the plan and ask for the execution route:
- **Subagent-driven** (`nn-dev-subagent-driven-development`): fresh implementer and
  fresh reviewer per task, whole-branch review at the end. Most thorough.
- **Inline**: you implement task by task in this session, one whole-branch review at the
  end. Cheapest.

Recommend one, with one sentence of reason (interface coupling, number of tasks, cost of
a shipped mistake). Then stop and wait for the human.
