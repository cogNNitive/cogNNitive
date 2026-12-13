# Delta for procedures

Issue #1533. Separates produced `Artifact` outputs from external inputs referenced via `Work.input`, aligns `Artifact.kind` and frontmatter `slots` validation, and preserves derived procedure I/O.

## MODIFIED Requirements

### Requirement: A procedure derives its inputs from the step graph
The procedure graph MUST derive a procedure's inputs as every external resource a step reads through `input` that no step of the same procedure produces (a `{slot}`, source path, or `model@element` address), in the order its steps declare them, followed by the parameter slots the procedure declares.
A procedure MUST emit an error diagnostic (`UNPRODUCED_ARTIFACT`) when an `Artifact` element has zero producer steps, because `Artifact` elements represent produced outputs only.
A procedure MUST allow `Work.input` to reference either an internal `@artifact` produced by an earlier step (handoff) or an external resource (`{slot}`, source path, or `model@element` address).

#### Scenario: An unproduced Artifact emits UNPRODUCED_ARTIFACT
- GIVEN a procedure declaring `## NN Artifact: Template Element` with zero producer steps
- WHEN `procedureGraph` or `validate_procedure` inspects it
- THEN an error diagnostic `UNPRODUCED_ARTIFACT` MUST be emitted for `template-element`

#### Scenario: Work.input references an external slot, path, or element address
- GIVEN a procedure whose step declares `input:: {template}` (or a source path or `model@element` address) and no `Artifact` element for it
- WHEN `procedureGraph` and `validate_procedure` inspect it
- THEN `inputs.artifacts` MUST include `{template}` without emitting `UNPRODUCED_ARTIFACT`

## ADDED Requirements

### Requirement: Unknown Artifact kind is reported as an error diagnostic
The procedure graph MUST emit an error diagnostic (`UNKNOWN_ARTIFACT_KIND`) when an `Artifact` declares a `kind::` value other than `file`, `element`, or `changeset`, instead of silently degrading it to `file`.

#### Scenario: Unknown Artifact kind emits UNKNOWN_ARTIFACT_KIND
- GIVEN an `Artifact` declaring `kind:: value`
- WHEN `procedureGraph` or `validate_procedure` inspects it
- THEN an error diagnostic `UNKNOWN_ARTIFACT_KIND` MUST be emitted

### Requirement: Frontmatter slots validate reference, address, value, and procedure kinds consistently
Frontmatter `slots` validation MUST accept `value`, `reference`, `address`, and `procedure` slot kinds across the parser, validator, and `procedure_start`, and MUST emit `INVALID_SLOT_DECL` for malformed slot declarations or unknown slot kinds.
`procedure_start` MUST treat `value`, `reference`, and `address` slots as run parameters (applying defaults and enforcing `required: true`), while leaving `procedure` slots to scope fills.

#### Scenario: Reference and address slots validate and run without INVALID_SLOT_DECL
- GIVEN a procedure whose frontmatter declares `slots` with `kind: reference` and `kind: address`
- WHEN `loadScopeProcedures`, `validate_procedure`, and `procedure_start` inspect or start it
- THEN no `INVALID_SLOT_DECL` error MUST be emitted and `required: true` MUST be enforced for both slots
