# Delta for executions

Issue #1533. Stops creating orphan `Run Artifact` rows for unproduced external inputs, freezes external inputs into `Input` rows and step claims, and wires external input staleness into `foldRun`.

## ADDED Requirements

### Requirement: procedure_start creates Run Artifact rows only for produced artifacts
`procedure_start` (and `rebase`) MUST create `Run Artifact` rows only for `Artifact` elements that have at least one producer step (`producers.length > 0`).

#### Scenario: External input creates no Run Artifact row
- GIVEN a procedure whose step reads external input `input:: {template}` and produces `@instance-element`
- WHEN `procedure_start` creates the run
- THEN a `Run Artifact` row MUST exist for `instance-element` and NO `Run Artifact` row MUST exist for `template`

### Requirement: External inputs are frozen in Input rows and step claims
`procedure_start` and step claims (`action=start`, `action=run`, and implicit claim on `action=complete`) MUST freeze external inputs read by the run or step into `Input` rows (`value` plus `rev`, where `rev` is SHA-256 for files and the latest applied change revision for elements) and into the claiming step's frozen `inputs`.

#### Scenario: Starting a run freezes external input value and revision
- GIVEN a procedure with `input:: {template}` where `{template}` resolves to an element or file with a known revision
- WHEN `procedure_start` starts the run and a step reading it is claimed
- THEN an `Input` row MUST record its `value` and `rev`, and the `Step Run` row's frozen `inputs` MUST record its `rev`

### Requirement: foldRun reopens steps and marks outputs stale when a frozen external input changes
When a `done` step froze an external input revision (on `Step Run.inputs` or `run.inputs`) and `opts.currentRevs` supplies a different live revision for that input, `foldRun` MUST mark the step's validated outputs `stale` and MUST reopen the dependent step (`reopened`), setting `currentStep` to the earliest reopened step.

#### Scenario: Modifying an external file or element reopens the dependent step
- GIVEN a run where `step1` froze external input `brief` at revision `rev1` and completed with output `report`
- WHEN the live revision of `brief` changes to `rev2`
- THEN `foldRun` MUST mark `report` as `stale`, set `step1` status to `reopened`, include `step1` in `reopened`, and set `currentStep` to `step1`
