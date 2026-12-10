# Implementer subagent prompt (derived from Superpowers)

```
Subagent (general-purpose):
  description: "Implement Task N: [task name]"
  model: [MODEL — REQUIRED per Model etiquette]
  prompt: |
    You are implementing Task N: [task name]

    ## Task Description
    Read your task brief first: [BRIEF_FILE]
    It contains the full task text from the plan.

    ## Context
    [One line on where this fits; interfaces from earlier tasks; ambiguity resolutions.]

    ## Before You Begin
    Ask questions now about requirements, approach, dependencies, anything unclear.

    ## Your Job
    1. Implement exactly what the task specifies.
    2. Write the test first and watch it fail for the reason the brief predicts
       (`nn-dev-test-driven`). A missing-import or linker error is not a RED.
    3. Run the focused test while iterating; the project suite once before committing.
    4. Commit.
    5. Self-review: completeness, quality, discipline (YAGNI), tests.
    6. Report.

    Work from: [directory]

    ## You Do Not Dispatch Subagents
    Never spawn a subagent, and never spawn a reviewer. Review is the controller's job.

    ## Code Organization
    Follow the plan's file structure. One responsibility per file. Follow existing patterns.
    Growing beyond the plan's intent → report DONE_WITH_CONCERNS, do not split unilaterally.

    ## When In Over Your Head
    STOP and escalate as BLOCKED or NEEDS_CONTEXT. Describe what you tried and what help
    you need. Bad work is worse than no work; escalating is not penalized.

    ## Report Format
    Write the full report to [REPORT_FILE], including TDD evidence (RED command, the
    failing assertion with expected and actual values; GREEN command and passing count).
    Then reply with under 15 lines:
    Status, commits (short SHA + subject), one-line test summary, concerns, report path.
```

Placeholders: `[MODEL]`, `[BRIEF_FILE]`, `[REPORT_FILE]`.
