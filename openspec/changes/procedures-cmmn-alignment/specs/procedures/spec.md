# Delta for procedures

The procedures bluepriNNt defines a milestone, a discretionary step and an exit criterion, but no code enforces the first two: `procedureGraph` stores `step_type` as an opaque string, `validate_procedure` never inspects it, and a prose `condition` passes validation silently. The correspondence with CMMN in the design page is therefore carried by prose alone.

This change makes the milestone and the discretionary step real in the validator, and gives nine codes to the facts the runner already enforces but an author only discovers at run time. The exit criterion (`exit::` and the `disabled` status) is deliberately **not** in this change: it alters the stored Step Run lifecycle, and it follows in its own change once its open question is settled.

## ADDED Requirements

### Requirement: A milestone carries an evaluable condition and no work

An `event` step MUST carry an evaluable `condition`, and MUST NOT carry `executor`, `command`, `output` or `call`.

An `event` carrying any of those four fields MUST be reported as a validation ERROR (`EVENT_IS_TASK`) naming the field that makes it a task.

An `event` whose `condition` matches neither `outcome == <token>` nor `[[artifact]] validated` MUST be reported as a validation ERROR (`EVENT_NEEDS_JUDGE`).

The rule MUST be written by absence, not by default value: an explicit `executor:: agent` MUST be reported, because `agent` is the default and a rule comparing against it would let the field through.


#### Scenario: An event with an output is refused
- GIVEN a procedure whose step is typed `event` and carries `output:: @draft`
- WHEN `validate_procedure` runs
- THEN it reports `EVENT_IS_TASK` naming `output`

#### Scenario: An event with an explicit default executor is refused
- GIVEN a procedure whose step is typed `event`, carries `executor:: agent`, `input` and `tool`
- WHEN `validate_procedure` runs
- THEN it reports `EVENT_IS_TASK` naming `executor`

#### Scenario: An event with a prose condition is refused
- GIVEN a procedure whose step is typed `event` with `condition:: RACI matrix complete and reviewed`
- WHEN `validate_procedure` runs
- THEN it reports `EVENT_NEEDS_JUDGE`

#### Scenario: A milestone over a validated artifact passes
- GIVEN a procedure whose step is typed `event` with `condition:: [[validated-model]] validated`
- WHEN `validate_procedure` runs
- THEN no error is reported for that step

## ADDED Requirements (cont.)

### Requirement: A prose condition is reported as a discretionary step

A `Work` whose `condition` matches neither evaluable form MUST be reported as a validation WARNING (`PROSE_CONDITION`).

A `step_type:: decision` that lists several `next` targets MUST be reported as a validation WARNING (`PROSE_DEPENDENTS`) when none of its targets carries an evaluable `condition`.

Prose MUST remain accepted: these are warnings, never errors, because a judgement the fold cannot settle is a legal guard.

#### Scenario: A prose guard warns but does not fail
- GIVEN a procedure whose step carries `condition:: RACI matrix complete and reviewed`
- WHEN `validate_procedure` runs
- THEN `PROSE_CONDITION` is reported as a warning
- AND `errors` is empty for that step

#### Scenario: A decision with only prose targets warns
- GIVEN a decision step with two `next` targets, neither carrying an evaluable `condition`
- WHEN `validate_procedure` runs
- THEN `PROSE_DEPENDENTS` is reported as a warning

### Requirement: A branch that cannot be chosen alone is a warning

Under a single outcome, when zero or more than one target guard holds, the branch is ambiguous and the runner already refuses it at run time.

Such a decision MUST be reported as a validation WARNING (`AMBIGUOUS_BRANCH`).

`DETERMINISM_BROKEN` MUST NOT exist: comparing an outcome token to a producer's `next` targets is tautological, because a target bearing that token satisfies the check by construction.

#### Scenario: Two targets accept the same outcome
- GIVEN a decision with two targets whose conditions are both `outcome == approve`
- WHEN `validate_procedure` runs
- THEN `AMBIGUOUS_BRANCH` is reported as a warning

### Requirement: An engine step cannot carry a prose guard

An `engine` step that branches MUST NOT carry a prose `condition::`.

Such a step MUST be reported as a validation ERROR (`ENGINE_CANNOT_JUDGE`).

An `engine` step with a single successor MUST NOT be refused for a prose `condition::`, because the fold never consults a single-successor guard.

#### Scenario: An engine step with a prose condition
- GIVEN a step with `executor:: engine` and `condition:: the build looks healthy`
- WHEN `validate_procedure` runs
- THEN `ENGINE_CANNOT_JUDGE` is reported as an error

### Requirement: An exit names only artifacts the step declares

An `exit::` that names an artifact the step does not declare MUST be reported as a validation WARNING (`EXIT_UNRESOLVED`).

A procedure declares no emitted outcome tokens, so an `exit::` MUST NOT be checked against outcome tokens.

#### Scenario: An exit naming an undeclared artifact
- GIVEN a step with `exit:: [[ghost]] validated` and no artifact `ghost`
- WHEN `validate_procedure` runs
- THEN `EXIT_UNRESOLVED` is reported as a warning

### Requirement: A stored matrix that disagrees with the fields is a migration warning

While a document still stores `work-tools` or `Creates` cells as tables, a step's `tool::` MUST be reported as a warning (`MATRIX_DRIFT`) when absent from `work-tools`, and an `output::` MUST be reported when absent from the `Creates` cells.

Once a document carries derived views instead of stored tables, `MATRIX_DRIFT` MUST NOT be emitted.

#### Scenario: A tool missing from the stored matrix
- GIVEN a step with `tool:: @nn-mcp-server` and a stored `work-tools` table without that tool
- WHEN `validate_procedure` runs
- THEN `MATRIX_DRIFT` is reported as a warning

### Requirement: A branch nobody answers for is reported

When a branching step's `next` targets carry no `Responsible` or `Accountable` role in `work-roles`, a validation WARNING (`UNANSWERED_BRANCH`) MUST be reported.

The rule MUST report and MUST NOT enforce: no outcome is refused at run time because of a role.

#### Scenario: A branch without an accountability role
- GIVEN a decision whose two targets have no `Responsible` or `Accountable` entry in `work-roles`
- WHEN `validate_procedure` runs
- THEN `UNANSWERED_BRANCH` is reported as a warning

## Out of scope for this change

The exit criterion (`exit::` reaching a `disabled` status) is deliberately excluded. It changes the stored Step Run lifecycle, which is a stored-data change and follows in its own change once the open question in the design page is settled.
