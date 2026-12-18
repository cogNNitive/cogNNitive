# Delta for console-regeneration

Every apply ended by regenerating the whole domain console before it answered, so the time
of an apply grew with the size of the domaiNN (issue #1715). An apply now asks for the
regeneration and answers at once, through the background worker procedure runs already use.

## ADDED Requirements

### Requirement: An apply regenerates the console in the background
An apply that commits changes (`apply_change`, and `import_console` with `apply`) MUST request the domain console regeneration from the existing background refresh worker (`console-refresh`) and MUST answer without waiting for that regeneration.
The apply result MUST carry `console_regenerating: true` when the worker was asked, or `console_warning` when the request could not be scheduled, and MUST NOT carry a `console` outcome for a regeneration it did not wait for.
A refresh request MUST be recordable without a procedure run, and requests that arrive inside the debounce window MUST become one export, whether they come from applies, from runner writes or from both.
The domain manifest reconciliation that precedes the regeneration when an apply created or removed models MUST still complete before the apply answers.
The apply's `next_steps` MUST say that the console is being regenerated rather than that it is up to date.

#### Scenario: An apply answers before the console is written
- GIVEN a domaiNN whose whole-domain export takes longer than the apply itself
- WHEN `apply_change` applies a changeset
- THEN the result MUST return with `console_regenerating: true` before the console file is rewritten, and the console MUST be rewritten afterwards by the background worker

#### Scenario: A burst of applies becomes one export
- GIVEN three `apply_change` calls made inside the refresh debounce window
- WHEN the background worker runs
- THEN it MUST export the console once and record that export as covering the latest request

#### Scenario: A worker that cannot start is a warning, not a failed apply
- GIVEN a domaiNN where no console writer can be resolved
- WHEN `apply_change` applies a changeset
- THEN the apply MUST report its own success unchanged and carry `console_warning` naming the cause

### Requirement: A failed background regeneration is reported on the next console result
When the last background regeneration of a domaiNN failed, the next nn-mcp result that reports on that domaiNN's console (an apply, `propose_changeset`, `regenerate_console` or a runner read) MUST carry `console_warning` with the recorded cause, until a later regeneration succeeds.

#### Scenario: The next apply reports the earlier failure
- GIVEN a background regeneration that recorded `failed` in `.cognnitive/console-refresh/done.json`
- WHEN the next `apply_change` on that domaiNN answers
- THEN its result MUST carry `console_warning` naming the recorded error

### Requirement: Review-facing regenerations stay synchronous
`propose_changeset`, `supersede_changeset`, `withdraw_changeset` and an explicit `regenerate_console` call MUST keep regenerating the console before they answer and MUST keep reporting its outcome in their `console` field, because a person reads the console right after them.

#### Scenario: A proposal is reviewable when the call returns
- GIVEN a domaiNN with a background refresh pending from an earlier apply
- WHEN `propose_changeset` writes a proposal
- THEN its result MUST carry the `console` outcome of a regeneration that already includes the proposal
