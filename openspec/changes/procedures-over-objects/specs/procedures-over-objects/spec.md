# procedures-over-objects

Phase 2 of `openspec/decisions/object-procedure-model.md`. The new syntax is added beside the present one: a
procedure that declares no object, no result and no rule runs exactly as before. Composition (`with`,
`for_each`), the console views and the removal of the old syntax are later phases.

## ADDED Requirements

### Requirement: A procedure declares the objects it works on

A `Procedure` MAY declare `receives` and `creates` as lists of `name: Concept`, and every name MUST be unique among the objects and the steps of the procedure.

#### Scenario: A received object is missing

- **WHEN** a run of a procedure that receives `client` starts without an address for it
- **THEN** it is refused with `OBJECT_REQUIRED` and nothing is written

#### Scenario: The address names another kind of object

- **WHEN** the address given for `client: Client` is an element of another concept
- **THEN** it is refused with `OBJECT_CONCEPT_MISMATCH`

#### Scenario: A created object

- **WHEN** the step that writes `@contract draft` completes with the address of the contract it created
- **THEN** the run records that address, and a later pass through the step keeps the same object

### Requirement: A step requires the state and the fields of its objects

A step whose `input` names `@object state` or `@object.field` MUST NOT start while the object is in none of the states named for it or the field is empty.

#### Scenario: The wrong state

- **WHEN** a step that reads `@contract revised` starts while the contract is `draft`
- **THEN** it is refused with `OBJECT_STATE_MISMATCH`, naming both states

### Requirement: A step leaves its objects as it declares

A step whose `output` names `@object state` or `@object.field` MUST NOT complete until the object is in that state and the field holds a value, and a completion that finds the state unchanged MUST move it in the same atomic changeset.

#### Scenario: The outcome decides the state

- **WHEN** a review whose output is `[approve → @contract revised, change → @contract draft]` completes with `approve`
- **THEN** the contract moves to `revised` in the changeset that completes the step

#### Scenario: The state has an unmet condition

- **WHEN** the transition is refused because a condition is unmet or a person must review it
- **THEN** neither the step nor the object changes, and the answer says a person must make that change

#### Scenario: An outdated file

- **WHEN** a step that writes `@contract.document` completes while the current document is outdated
- **THEN** it is refused with `OUTPUT_OUTDATED`

### Requirement: A run stops when its object moved

While a step is open, a run MUST report itself as blocked and refuse to complete the step when the state of one of its objects is no longer the one it found at the start and this step did not move it.

#### Scenario: Two runs on one contract

- **WHEN** another run moves the contract from `draft` to `cancelled` while this run is reviewing it
- **THEN** this run is blocked and its completion is refused with `OBJECT_STATE_CHANGED`

### Requirement: A rule decision is taken from the data

A decision step with `executor:: engine` and no `command` MUST be decided by trying its labels in order as conditions over `object.field`, MUST end in `else`, and MUST NOT accept an outcome from an actor.

#### Scenario: A large amount

- **WHEN** `next:: [contract.amount > 10000 → @authorize, else → @send]` runs with an amount of 12000
- **THEN** the run moves to `authorize` and records the rule that held

#### Scenario: No else

- **WHEN** the last label of a rule decision is not `else`
- **THEN** the procedure is not runnable and the diagnostic is `INVALID_RULE`

### Requirement: A decision by judgement records its reason

A completion MAY carry a `reason`, recorded on the step, and an agent's decision step in a procedure that declares objects MUST carry one.

#### Scenario: An agent decides without saying why

- **WHEN** an agent completes such a decision with an outcome and no reason
- **THEN** it is refused with `REASON_REQUIRED`

### Requirement: An automatic step renders a file from the template of its field

An `executor:: engine` step without `command` whose only output is an `@object.field` of type file MUST record the next version from the `template` the field declares, and MUST wait for a person when the current version is theirs.

#### Scenario: The document is up to date

- **WHEN** the current version came from the template and nothing it read changed
- **THEN** the step completes without writing another version

#### Scenario: The current version is signed

- **WHEN** the current version is `received`
- **THEN** the new version is recorded, the field stays on the signed one and the step waits for a person

### Requirement: A file that belongs to no object is a step result

A step MAY declare `result`, MUST NOT complete without that file, and a later step of the same run MAY read it as `@step.result`.

#### Scenario: A private result

- **WHEN** the step `audit` declares `result:: findings.md` and completes its second attempt
- **THEN** the row records the path and sha256 of that attempt's own file, and the first attempt's file is kept

#### Scenario: A result nobody wrote

- **WHEN** the file is not there
- **THEN** the completion is refused with `MISSING_RESULT`, naming the path

### Requirement: A step may have a deadline that only warns

A step MAY declare `deadline` as a number of hours, days or weeks counted from its start, and passing it MUST be reported without changing the run.

#### Scenario: Three weeks waiting

- **WHEN** a step with `deadline:: 14d` has been waiting for 21 days
- **THEN** `procedure_pending` lists it as overdue and the run can still continue
