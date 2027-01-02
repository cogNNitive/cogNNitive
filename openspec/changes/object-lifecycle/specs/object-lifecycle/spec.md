# object-lifecycle

Phase 1 of `openspec/decisions/object-procedure-model.md`. Procedures and runs do not change.

## ADDED Requirements

### Requirement: A file field holds the versions of an artifact

A change that records a new version of an artifact MUST write a new file, never overwrite an existing one, and move the object's `type:: file` field to it in the same atomic changeset, starting at `V_1-0-0`.

#### Scenario: First version

- **WHEN** a contract with no document receives its first rendered document
- **THEN** the file is written as `V_1-0-0` and the contract's `document` field holds its path

#### Scenario: The commit fails

- **WHEN** the changeset that records a new version does not apply
- **THEN** the field keeps its previous value and no new file is left behind

### Requirement: Each version states its origin and its hash

A recorded artifact version MUST carry its sha256 and exactly one origin among `template`, `authored`, `edited` and `received`.

#### Scenario: A signed contract comes back

- **WHEN** a person records the PDF the client signed
- **THEN** it becomes the next version of the same field with origin `received`

#### Scenario: A file changed without a record

- **WHEN** the bytes of the current version no longer match its recorded hash
- **THEN** the artifact is reported as edited without a record

### Requirement: A version records the values it was made from

A version with origin `template` or `authored` MUST record a `basis` listing the address of each value it read and the sha256 of that value, kept apart from `evidence`; an `edited` version MUST keep the `basis` of the version it edits.

#### Scenario: The object is still open

- **WHEN** a document is rendered from an object in an open model
- **THEN** the changeset applies and its `basis` names the fields the template resolved and the template's sha256

#### Scenario: A rendered document is edited by hand

- **WHEN** a person records an `edited` version and a value the original used changes later
- **THEN** the edited version is reported as outdated

#### Scenario: Evidence is unchanged

- **WHEN** a change cites an open model as `evidence`
- **THEN** it is still refused with `CITATION_NOT_CLOSED`

### Requirement: An outdated artifact is reported and never rewritten

An artifact MUST be reported as outdated when a value in the `basis` of its current version no longer has its recorded hash, unless the object is in a final state, and the file MUST NOT be modified.

#### Scenario: A value it used changes

- **WHEN** the amount of a draft contract changes after its document was rendered
- **THEN** the document is reported as outdated and its bytes are unchanged

#### Scenario: A value it did not use changes

- **WHEN** the client's phone number changes and the template does not use it
- **THEN** the document is not reported as outdated

#### Scenario: The object is in a final state

- **WHEN** the client's address changes and the contract is `signed`, a state with no outgoing transitions
- **THEN** the contract's document is not reported as outdated

### Requirement: A received or edited version is replaced only by a person

A change that replaces a current version whose origin is `received` or `edited` MUST be refused unless a person confirms it.

#### Scenario: An agent regenerates a signed contract

- **WHEN** an agent records a rendered version while the current version is `received`
- **THEN** the version is recorded, the field stays on the signed one and a person decides

### Requirement: A transition may declare conditions

A `select` field that declares `transitions` MUST accept conditions per target value, and a write that reaches that value with an unmet condition MUST be refused unless the changeset carries the provenance of a person and the change gives a reason in `notes`.

#### Scenario: A person continues

- **WHEN** a person moves a contract to `sent` with an outdated document and gives a reason
- **THEN** the change applies and its record holds the unmet condition and the reason

#### Scenario: An agent does not

- **WHEN** an agent attempts the same change with a reason
- **THEN** it is refused, naming the unmet condition

#### Scenario: An undeclared transition

- **WHEN** a person moves a contract along an edge `transitions` does not declare and gives a reason
- **THEN** it is refused with `TRANSITION_NOT_ALLOWED`

### Requirement: A change after the state was set is reported

An object whose current state is listed in the `conditions` of its state field MUST be reported as changed since it reached that state when a later changeset changed its fields, its parts or its artifacts, and its state MUST NOT change by itself.

#### Scenario: A document is edited after approval

- **WHEN** a new `edited` version of the document is recorded on a `revised` contract
- **THEN** the contract stays `revised` and is reported as changed since then

#### Scenario: A state that vouches for nothing

- **WHEN** a `draft` contract changes and `conditions` does not list `draft`
- **THEN** nothing is reported and the contract moves on as before

#### Scenario: Both in one changeset

- **WHEN** one changeset records the signed document and moves the contract to `signed`
- **THEN** nothing is reported

#### Scenario: Moving on with the notice pending

- **WHEN** a contract reported as changed is moved to its next state
- **THEN** the change is refused unless a person gives a reason
