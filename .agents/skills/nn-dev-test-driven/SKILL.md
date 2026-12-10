---
name: nn-dev-test-driven
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers, extracted from Superpowers' test-driven-development. Iron law (no production code without a failing test first), RED-GREEN-REFACTOR loop, test quality rules, and a hard evidence contract for task reports. Trigger: test first, red green refactor, TDD, write the failing test.
---

# nn-dev-test-driven

Derived from [Superpowers](https://github.com/obra/superpowers) `test-driven-development` (MIT).

## The iron law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

Code written before its test is deleted, not kept as reference. Delete means delete.

The law is about the code under test, not about who types it. If the implementation
already exists when the task starts, the task has no RED and cannot claim one: see
**No simulated RED** below.

## The loop

1. **RED** — write one minimal test naming one behavior, with the spec's exact values.
   Real code over mocks; mock only when unavoidable.
2. **Verify RED** — run it. It must fail, for the expected reason (missing behaviour, not
   a typo, not a missing import). A test that passes immediately is testing existing
   behavior: fix the test or delete the code and start over.
3. **GREEN** — the simplest code that passes. No extra options, no "while I'm here".
4. **VERIFY GREEN** — the focused test passes, and the project suite passes. Run the
   project's own test command, not only your file. Any failure, including one you did
   not cause, is reported by name: a red test you watched scroll past is a report
   falsified by omission.
5. **REFACTOR** — remove duplication, improve names. Tests stay green. No new behavior.

## No simulated RED

These are not RED evidence and must never be reported as such:

- renaming the import in a copy of the test so the module cannot be found;
- commenting out the implementation and re-running;
- writing the test against a stub you already control;
- a linker or loader error that aborts the whole file before any assertion runs.

A genuine RED names the assertion that failed and the value it produced instead of the
expected one. When the environment makes a genuine RED impossible (the code already
landed on `main`, the task only pins existing behaviour), say so in the report and in the
plan; never convert a pin into a closed RED.

## Test quality

| Quality | Good | Bad |
|---|---|---|
| Minimal | One behavior; "and" in the name → split | `validates email and domain` |
| Clear | Name states the behavior | `test1` |
| Intent | Demonstrates the API you want | Encodes the current implementation |

Before writing a test, name the production change that would make it fail. If you cannot,
it tests nothing.

## Report contract (feeds `nn-dev-subagent-driven-development`)

Every task report carries TDD evidence:
- **RED**: the command, the failing assertion, the expected and actual values, and why
  that failure is the one the task predicted.
- **GREEN**: the command and the passing count.
- **Suite**: the project test command and its result.
- **PIN**, when the task only locks existing behaviour: the command, the passing count,
  and the sentence that says no new code was written.

Missing evidence is a finding, not a formality.
