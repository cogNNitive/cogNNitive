---
name: nn-dev-friction-audit
version: "0.1.0"
description: "Audit cogNNitive quality controls for user and developer friction, maintenance cost, and protective value."
---

# nn-dev-friction-audit

## Activation

Use when asked to audit quality gates, blocking checks, development friction, or stale safeguards in cogNNitive. Load `nn-dev-development` first. Work read-only unless the user authorizes changes.

## Rules

- Inspect actual code, callers, tests, and current instructions; historical records are context, not current contracts.
- Separate verified behavior, documented incidents, measured outcomes, and hypotheses. Cite paths and lines; state the revision and scope examined.
- Identify what each control protects, when it runs, whom it interrupts, and the consequences of weakening it. Do not treat security, data integrity, or a passing status as expendable.
- Count attributable code separately from whole-file size. Describe the method, period, and limitations of each measurement; shared paths do not prove simultaneous conflicts.
- Never infer time, frequency, savings, or a false-positive rate from static code alone. Respect the user's limits on tests, timing, remote access, and publication.
- Prefer a smaller scope or a warning only when the evidence supports it. Compare lost protection and ongoing maintenance against reduced friction.

## Workflow

1. Inventory the relevant user journey and development gates, starting with the user's example and expanding to related checks.
2. Trace conditions, consumers, exit codes, duplicate rules, and affected artifacts. Check for contradictory or stale instructions.
3. Rank candidates by value protected, user/developer friction, code and maintenance burden, confidence, and risk. Include controls worth retaining.
4. Propose the smallest defensible change, its tradeoffs, and a focused verification. Coordinate shared files with active work before editing.
5. Implement only authorized, understood changes; record unresolved candidates in the existing backlog or issue system under its rules.

## Output

Report findings with evidence, ranking and recommendations; distinguish completed changes from proposals. List checks actually run, unmeasured impact, remaining risks, and the next action. Do not claim completion for pending work.
