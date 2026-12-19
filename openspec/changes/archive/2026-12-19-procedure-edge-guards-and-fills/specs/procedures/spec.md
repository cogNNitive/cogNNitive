# Delta for procedures

A step's `condition::` was read two ways: as an edge guard on the target step and as a precondition on the step itself. An author who meant the second produced a branch no outcome could take, and `validate_procedure` reported the procedure valid. This change moves the guard onto the edge, makes the precondition the enforced `input::`, and adds `fills::` so a step can edit the fields of an element artifact while it runs.

## ADDED Requirements

### Requirement: A branch is declared on the deciding step as labelled edges

A step with more than one successor MUST label every edge in its `next::` list as `<label> → @<slug>`, and the parser MUST accept `->` for `→`.

A label MUST be an outcome token (a word the deciding step can produce) or an artifact guard written `@<artifact> validated`.

An edge whose label is neither an outcome token nor an artifact guard MUST be reported as a validation ERROR (`INVALID_EDGE_LABEL`).

A step with more than one successor and an unlabelled edge MUST be reported as a validation ERROR (`UNLABELLED_BRANCH`).

A single successor MUST stay `next:: @<slug>` with no label, and the fold MUST take it without evaluating a guard.

The run MUST record the label of the edge it took, and an edge labelled with an artifact guard MUST be open only while that artifact is validated.

#### Scenario: A decision labels each branch
- GIVEN a decision step with `next:: [approve → @publish, decline -> @rework]`
- WHEN the run records the outcome `decline`
- THEN the next step is `rework`

#### Scenario: A partly labelled branch is refused
- GIVEN a decision step with `next:: [approve → @publish, @rework]`
- WHEN `validate_procedure` runs
- THEN it reports `UNLABELLED_BRANCH`

#### Scenario: An artifact guard keeps a loop open
- GIVEN a step with `next:: [@report validated → @finish, revise → @write]`
- WHEN the artifact `report` is validated
- THEN the edge to `finish` is open

### Requirement: A step does not start while an internal input artifact is not validated

The runner MUST refuse to start a step with `INPUT_NOT_VALIDATED`, naming each input artifact and its status, when an input of the step is an artifact produced inside the procedure whose stored status is not `validated`, and nothing MUST be written.

An input artifact declared `required:: false` and an external input MUST NOT be checked.

`validate_procedure` MUST report `INPUT_NOT_ALWAYS_PRODUCED` as an ERROR for a step whose internal input artifact is not produced on every path that reaches the step, except a step that lists the artifact among its own outputs.

#### Scenario: A step is refused before its input is validated
- GIVEN a step whose input artifact `draft-doc` has the status `produced`
- WHEN the actor starts the step
- THEN the runner refuses with `INPUT_NOT_VALIDATED` naming `draft-doc`

#### Scenario: An input produced on one branch only is refused
- GIVEN a step reached through two branches and an input artifact only one branch produces
- WHEN `validate_procedure` runs
- THEN it reports `INPUT_NOT_ALWAYS_PRODUCED`

### Requirement: A step fills the fields of an element artifact

A step MAY declare `fills:: @<artifact>.<field>, ...`, and each named artifact MUST be of `kind:: element` and an output of the step.

A `fills::` entry that is malformed, or names an artifact that is not an element or not an output of the step, MUST be reported as a validation ERROR (`INVALID_FILLS`).

The procedure state of a run MUST list, for the current step, each field to fill with its element address, its `target` (`<element>&<field>`) and its current value.

The runner MUST refuse the `complete` request of a step with `FILLS_INCOMPLETE`, naming each missing field, while a listed field is empty, and MUST record the element artifact as `validated` when every field has a value.

A console draft on a listed field MUST travel in one changeset together with the step's `complete` request.

#### Scenario: Completion is refused while a field is empty
- GIVEN a step with `fills:: @profile.account` and an empty `account`
- WHEN the actor requests `complete`
- THEN the runner refuses with `FILLS_INCOMPLETE` naming `account`

#### Scenario: One changeset fills and completes
- GIVEN a step with `fills:: @profile.account` and a console draft on `account`
- WHEN the console sends the draft and the `complete` request in one changeset
- THEN the step is done and the element artifact is `validated`

### Requirement: validate_procedure reports the design defects of a procedure

`validate_procedure` MUST report `CONDITION_REMOVED` as an ERROR for a step that still carries `condition::`, and the message MUST name the replacement: a label on the `next::` of the step that points at it, an `input::`, or a `Precondition:` sentence in the body.

`validate_procedure` MUST report `UNPRODUCIBLE_LABEL` for an artifact label no step produces (ERROR), for the label `waiting` or `failed` on an engine step (ERROR), and for a token no declared exit code of an engine step maps to (WARNING).

`validate_procedure` MUST report `DUPLICATE_FIELD` as a WARNING for a step that repeats a `key::` line, because the parser keeps the last one.

`validate_procedure` MUST report `FILE_ARTIFACT_MANY_WRITERS` as a WARNING for a `kind:: file` artifact that is an output of three or more steps, with the hint to model it as an element and fill it with `fills::`.

`validate_procedure` MUST report `AMBIGUOUS_BRANCH` as a WARNING when two edges of one step carry the same outcome token.

#### Scenario: A leftover condition is refused with its replacement
- GIVEN a step with `condition:: outcome == approve`
- WHEN `validate_procedure` runs
- THEN it reports `CONDITION_REMOVED` and names the step that points at it

#### Scenario: A repeated field is reported
- GIVEN a step with two `decision::` lines
- WHEN `validate_procedure` runs
- THEN it reports `DUPLICATE_FIELD`

### Requirement: The nn-update migration rewrites condition fields into edge labels

`migrate-domain.js --procedure-branches` MUST rewrite `condition:: outcome == <token>` into the label `<token>` on the `next::` of the step that points at the target, `condition:: [[artifact]] validated` into `input:: @artifact`, and a prose condition into a `Precondition:` sentence in the step body.

The rewrite MUST be idempotent, MUST keep the reference style and line endings of the document, and MUST report a condition whose target has no source step as `UNRESOLVED`.

The rewrite MUST write nothing without `--apply`.

#### Scenario: An outcome condition becomes a label
- GIVEN `review` with `next:: [@publish, @rework]` and `rework` with `condition:: outcome == decline`
- WHEN the codemod runs with `--apply`
- THEN `review` carries `decline → @rework` and `rework` has no `condition`

## REMOVED Requirements

### Requirement: A step guards its entry with a condition

**Reason**: One field served as an edge guard and as a precondition, so a precondition written as an edge guard produced an unreachable branch that validated clean.

**Migration**: Run `migrate-domain.js --procedure-branches --apply`; an outcome condition becomes a label on the source step's `next::`, an artifact condition becomes `input::`, and a prose condition moves to the step body.
