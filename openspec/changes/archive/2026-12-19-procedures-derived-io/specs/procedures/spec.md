# Delta for procedures

Issue #1532. The procedure contract becomes one derivation: a procedure declares no input and no output in its header, and the procedure graph derives both from the steps.

## ADDED Requirements

### Requirement: A procedure derives its inputs from the step graph
The procedure graph MUST derive a procedure's inputs as every Artifact a step reads through `input` that no step of the same procedure produces, in the order its steps declare them, followed by the parameter slots the procedure declares.
A procedure with no steps MUST declare no artifact input and no output, and MUST still list its declared slots as inputs.
A procedure MUST expose the derived inputs as `inputs: { artifacts, slots, items }` on its procedure graph, and no Procedure header field MAY declare an input.
A console that renders a procedure MUST show the derived inputs as the inputs of its procedure sheet.

#### Scenario: An artifact no step produces is an input
- GIVEN a procedure whose `review` step reads `input:: @draft-doc` and no step of that procedure produces `draft-doc`
- WHEN its procedure graph is built
- THEN `inputs.artifacts` MUST be `["draft-doc"]`

#### Scenario: A declared slot is an input
- GIVEN a procedure whose frontmatter declares `slots: [owner]`
- WHEN its procedure graph is built
- THEN `inputs.slots` MUST be `["owner"]` and its input items MUST list the slot after every external artifact

#### Scenario: A stub procedure declares nothing but its slots
- GIVEN a procedure header with no `Work` steps
- WHEN its procedure graph is built
- THEN `inputs.artifacts` and `outputs.items` MUST both be empty

### Requirement: A procedure derives its outputs from the step graph
The procedure graph MUST derive a procedure's outputs as every Artifact any step declares through `output`, in the order its steps declare them, split into final outputs (no step of the same procedure consumes the artifact) and intermediate handoffs (one step produces the artifact and another step reads it through `input`).
A procedure MUST expose the derived outputs as `outputs: { final, handoffs, items }` on its procedure graph, and each output item MUST name the steps that produce it.
A console that renders a procedure MUST mark each derived output as a final output or as an intermediate handoff.

#### Scenario: A produced and consumed artifact is a handoff
- GIVEN a procedure whose `draft` step declares `output:: @draft-doc` and whose `review` step declares `input:: @draft-doc`
- WHEN its procedure graph is built
- THEN `outputs.handoffs` MUST contain `draft-doc` and `outputs.final` MUST NOT

#### Scenario: A produced and never consumed artifact is final
- GIVEN a procedure whose only step declares `output:: @published-doc` and no step reads it
- WHEN its procedure graph is built
- THEN `outputs.final` MUST contain `published-doc`

## REMOVED Requirements

### Requirement: A Procedure declares its required inputs in the header
The `inputs_required` field on `Procedure` MUST NOT exist in the procedures bluepriNNt, and no procedure document MAY declare an `inputs_required::` line.
Its content is replaced by the inputs the procedure graph derives from the steps.

#### Scenario: The field is gone from the blueprint
- GIVEN the procedures bluepriNNt at `V_0-11-0`
- WHEN its schema is extracted
- THEN the `Procedure` concept MUST declare no `inputs_required` field

### Requirement: A Procedure declares its expected outputs in the header
The `outputs_expected` field on `Procedure` MUST NOT exist in the procedures bluepriNNt, and no procedure document MAY declare an `outputs_expected::` line.
Its content is replaced by the outputs the procedure graph derives from the steps.

#### Scenario: The field is gone from the blueprint
- GIVEN the procedures bluepriNNt at `V_0-11-0`
- WHEN its schema is extracted
- THEN the `Procedure` concept MUST declare no `outputs_expected` field

### Requirement: A Work step declares the path it produces
The `produces` field on `Work` MUST NOT exist in the procedures bluepriNNt, and no procedure document MAY declare a `produces::` line.
What a step produces is an `Artifact` its `output` names, which is the one form the runner verifies.

#### Scenario: The step's output is the only declaration
- GIVEN a Work step with `output:: @report` and no `produces` line
- WHEN its procedure graph is built
- THEN the step MUST list `report` in `outputs` and MUST NOT carry a `produces` property
