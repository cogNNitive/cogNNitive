---
name: nn-dev-scoped-re-review
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers, extracted from Superpowers' scoped re-review. Verifies that specific review findings were addressed in a fix commit range and that the fix broke nothing else. It is not a fresh review. Trigger: re-review fixes, verify findings addressed, fix round check.
---

# nn-dev-scoped-re-review

Derived from [Superpowers](https://github.com/obra/superpowers) `re-review-prompt.md` (MIT).

A fix was made in response to a findings list. This skill verdicts each finding and
inspects only the fix diff. It never re-reviews code the fix did not touch, and it never
becomes a second full review.

## Inputs

- The findings list, copied verbatim from the previous review (one bullet per finding).
- `FIX_BASE` = the head the previous review saw; `HEAD` = current.
- The implementer's report (fix reports appended at the end).
- One diff package: `git diff -U10 FIX_BASE..HEAD` plus `git log --oneline FIX_BASE..HEAD`.

## Scope

- Verdict every finding **ADDRESSED** or **NOT ADDRESSED** with `file:line` evidence.
  "Attempted" is not addressed: the defect must no longer exist.
- Check the fix diff for new Critical/Important breakage the fix itself introduced.
- Anything entirely outside the fix diff goes under **Out-of-Scope Observations**: it is
  recorded for the final review and does **not** extend the loop.

## Rules

The reviewer is read-only, never dispatches subagents, and never re-runs the suite to
confirm the implementer's report. A focused test only when reading the code raises a
specific doubt no existing run answers.

## Output format

```
### Finding Verdicts
- [finding] — ADDRESSED | NOT ADDRESSED, with file:line evidence.
### New Breakage in the Fix Diff
- severity, file:line, what; or "None".
### Out-of-Scope Observations
- one line each; or "None".
### Verdict
**Fix round:** All findings addressed, no new Critical/Important breakage | Findings remain open — list them.
```

## Loop contract

Five rounds maximum per task (rounds 1-3 resume the original implementer, 4-5 dispatch a
fresh one a tier higher). Every round ends with one scoped re-review. At the cap, the
controller adjudicates each open finding and ledgers the ruling.
