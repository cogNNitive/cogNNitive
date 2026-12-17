# Delta for runs

A step with `call` starts a separate run of the called procedure, and nothing records which run and step started it: real domaiNNs note the child run id by hand in prose or in an artifact (`factura-final` in LC_programas_NN). This change adds one optional pointer on the child run, written by the runner, and shows it both ways in the console. A run with no `caller` is a normal run; existing runs need no migration and no reader keeps a fallback.

## ADDED Requirements

### Requirement: A run records the step that called it
The `Procedure Run` header MUST accept an optional `caller` field of type `address` whose value is `<run-id>@<step-slug>`, the address of the `Step Run` row of the calling run, so one value names both the calling run and its calling step.
A run without `caller` MUST be valid and MUST fold, list and render exactly as before, and no reader MAY derive a `caller` from `params`, from an artifact or from prose.
The runs bluepriNNt that carries this field is `V_0-11-0`.

#### Scenario: A called run carries its caller
- GIVEN a run `cierre-ia-4` whose step `emitir-factura-final` declares `call:: emitir-factura-mensual-eoi`
- WHEN the actor starts a run of `emitir-factura-mensual-eoi` with `caller` `cierre-ia-4@emitir-factura-final`
- THEN the new run's header MUST hold `caller:: cierre-ia-4@emitir-factura-final`

#### Scenario: A run started on its own has no caller
- GIVEN a domaiNN with the procedure `bind-channel`
- WHEN a person starts a run of it with no `caller`
- THEN the run's header MUST hold no `caller` field and the run MUST be valid

### Requirement: procedure_start writes the caller and refuses one that addresses nothing
`procedure_start` MUST accept an optional `caller` argument and MUST write it into the header in the same atomic changeset that creates the run, so a person never types it.
`procedure_start` MUST refuse with `INVALID_ARGUMENT` a `caller` that is not a `<run-id>@<step-slug>` address, and MUST refuse with `CALLER_NOT_FOUND` a `caller` whose run does not exist in the domaiNN or holds no `Step Run` row with that slug; a refused start MUST write nothing.
`procedure_start` MUST NOT write to the calling run: the pointer lives on the called run only, so starting a child never moves the caller's `seq` and works whether the calling run is open or closed.

#### Scenario: An unknown caller step is refused
- GIVEN a run `capture-messages-1` with no `Step Run` row `start-bind`
- WHEN `procedure_start` starts `bind-channel` with `caller` `capture-messages-1@start-bind`
- THEN it MUST fail with `CALLER_NOT_FOUND` and no `runs/` folder MUST be created

#### Scenario: Starting a child leaves the caller untouched
- GIVEN an open run `parent-1` at `seq` 4 with a `Step Run` row `start-child`
- WHEN `procedure_start` starts a run with `caller` `parent-1@start-child`
- THEN `parent-1` MUST still be at `seq` 4 and its model MUST be byte-identical

### Requirement: The caller never changes after the start
No runner action, including `procedure_record` with `action=rebase`, `finish` or `cancel`, MUST add, change or remove `caller` on an existing run.

#### Scenario: A rebase keeps the caller
- GIVEN an open run whose header holds `caller:: parent-1@start-child` and whose definition grew
- WHEN `procedure_record` records `action=rebase`
- THEN the header MUST still hold `caller:: parent-1@start-child`

### Requirement: procedure_state reports the caller
`procedure_state` MUST return the run's `caller` as a string when the header holds one and MUST omit the key when it holds none.

#### Scenario: The state of a called run
- GIVEN a run whose header holds `caller:: parent-1@start-child`
- WHEN `procedure_state` reads it
- THEN the result MUST carry `caller: "parent-1@start-child"`

### Requirement: The console links a called run and its caller both ways
The console payload MUST carry each run's `caller`, and the run view MUST render it as a link that opens the calling run at its calling step; a `caller` whose run is not in the payload MUST render as plain text.
The run view of a step that declares `call` MUST list every run of the payload whose `caller` addresses that run and step, each as a link that opens that run, computed from the payload with no stored back-reference.

#### Scenario: From the parent step to its child runs
- GIVEN the payload holds a run `parent-1` and two runs whose header holds `caller:: parent-1@start-child`
- WHEN a person opens `parent-1` at step `start-child` in the console
- THEN the step MUST list both runs as links

#### Scenario: From the child run to its caller
- GIVEN a run whose header holds `caller:: parent-1@start-child` and `parent-1` is in the payload
- WHEN a person opens that run in the console
- THEN the run view MUST show a link that opens `parent-1` at step `start-child`
