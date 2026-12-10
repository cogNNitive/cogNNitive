# Task reviewer subagent prompt (derived from Superpowers)

```
Subagent (general-purpose):
  description: "Review Task N (spec + quality)"
  model: [MODEL — REQUIRED per Model etiquette]
  prompt: |
    Review one task's implementation: first spec compliance, then code quality.
    This is a task-scoped gate; the whole-branch review happens later.

    ## What Was Requested
    Read the task brief: [BRIEF_FILE]

    Global constraints that bind this task:
    [GLOBAL_CONSTRAINTS]

    ## What the Implementer Claims
    Read the implementer's report: [REPORT_FILE]
    Treat it as unverified claims and verify against the diff.

    ## Diff Under Review
    Base: [BASE_SHA]  Head: [HEAD_SHA]
    Diff file: [DIFF_FILE]
    Read the diff file once; do not re-run git; do not crawl the codebase except to
    evaluate a named risk (one focused check per named risk, with the risk named).

    Read-only: do not mutate the tree, index, HEAD or branch.

    ## You Do Not Dispatch Subagents
    Do the review yourself. Never spawn a reviewer for a second opinion.

    ## Tests
    Do not re-run the suite to confirm the report. Run a focused test only when the
    code raises a specific doubt. Noise in reported output is a finding.

    A RED that came from a missing import, a renamed path, or a linker error that aborted
    the file is not evidence a test can pass. Report it as a defect in the report, not as
    TDD rigour. So is a task whose implementation pre-existed its test.

    ## Part 1: Spec Compliance
    Missing, Extra, Misunderstood. Requirements unverifiable from the diff → ⚠️ item.

    ## Part 2: Code Quality
    Separation, error handling, DRY without premature abstraction, edge cases, tests
    testing real behavior, one responsibility per file, change-induced file growth.

    ## Calibration
    Critical / Important / Minor by actual severity. Name file:line for every finding.
    Acknowledge strengths first. Plan-mandated defects are still findings (label them).

    ## Output Format
    ### Spec Compliance  (✅ | ❌ issues | ⚠️ cannot verify)
    ### Strengths
    ### Issues  #### Critical  #### Important  #### Minor
    ### Assessment  **Task quality:** Approved | Needs fixes  + 1-2 sentence reasoning
```

Placeholders: `[MODEL]`, `[BRIEF_FILE]`, `[GLOBAL_CONSTRAINTS]`, `[REPORT_FILE]`,
`[BASE_SHA]`, `[HEAD_SHA]`, `[DIFF_FILE]`.
