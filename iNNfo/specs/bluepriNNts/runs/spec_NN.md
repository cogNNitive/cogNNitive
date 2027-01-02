---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/runs/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
blueprint_version: "V_0-13-0"
title: "Runs Blueprint"
description: "Level-2 blueprint recording runs of procedures as models with state: one instance model per run, holding its header, one row per step and one row per artifact; the history of the run is the change log of that model."
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: false
  graph_edge:
    enabled: false
  sequence:
    enabled: true
nature:
  structure: members
  ownership: authored
  role: procedure-run
---

# NN index

* [[Procedure Run]]
  * [[Step Run]]
  * [[Run Artifact]]
  * [[Run Input]]
  * [[Run Object]]
  * [[Step Request]]

# NN Concept Definition

## NN Concept Definition: Procedure Run
icon:: play-circle
type:: list
color:: purple
weight:: 100
storage:: distributed
placement:: "runs/{slug}/"

## NN Concept Definition: Step Run
icon:: list-checks
type:: list
color:: blue
weight:: 90
description:: One row per step of the procedure. Its slug is the step slug. Mutable: the runner writes it as the step advances.

## NN Concept Definition: Run Artifact
icon:: package
type:: list
color:: orange
weight:: 80
description:: One row per artifact of the procedure. Its slug is the artifact slug. Mutable: verification and staleness move it.

## NN Concept Definition: Run Input
icon:: log-in
type:: list
color:: grey
weight:: 70
description:: A computed or entered input the run recorded, with its revision. One row per input name.

## NN Concept Definition: Run Object
icon:: box
type:: list
color:: teal
weight:: 65
description:: One row per object the run works on, named as the procedure names it. It says which object it is and what the run last saw; the state is the object's own.

## NN Concept Definition: Step Request
icon:: inbox
type:: list
color:: yellow
weight:: 60
description:: One row per human request that an action be recorded on a step. Intent, never state: only the runner consumes it, and it never moves a Step Run row by itself.

# NN Field Definition

## NN Field Definition: procedure
concept:: Procedure Run
type:: address
description:: Address of the Procedure or root Step this run executes (model@element or document@container).

## NN Field Definition: def_rev
concept:: Procedure Run
type:: string
description:: knowledge_version of the procedure model when the run started; the run follows that revision to the end.

## NN Field Definition: params
concept:: Procedure Run
type:: string
description:: Opaque parameters the run was started with (a JSON object of slot values).

## NN Field Definition: caller
concept:: Procedure Run
type:: address
description:: Optional. Address of the Step Run row of the run that called this one, as <run-id>@<step-slug>. Written once by procedure_start and never changed; absent on a run started on its own.

## NN Field Definition: seq
concept:: Procedure Run
type:: number
description:: The run's write counter. Every runner changeset increments it with a from guard, so any concurrent write to the same run conflicts the whole changeset.

## NN Field Definition: status
concept:: Procedure Run
type:: select
options:: [open, paused, completed, failed, cancelled]
transitions:: {"": ["open"], "open": ["paused", "completed", "failed", "cancelled"], "paused": ["open", "completed", "failed", "cancelled"], "completed": [], "failed": [], "cancelled": []}
description:: The stored lifecycle of the run. The status the tools return is the fold's derived RunStatus, which reports paused when this is paused.

## NN Field Definition: status
concept:: Step Run
type:: select
options:: [pending, active, waiting, done, failed]
transitions:: {"": ["pending"], "pending": ["active", "failed", "done"], "active": ["waiting", "done", "failed", "pending"], "waiting": ["active", "done", "failed", "pending"], "failed": ["active"], "done": ["active", "pending"]}
description:: The stored lifecycle of a step row (pending, active, waiting, done, failed). Each row only takes the edges of its own lifecycle. A step row goes back to pending only when a loop's back-edge reopens it.

## NN Field Definition: status
concept:: Run Artifact
type:: select
options:: [expected, produced, validated, rejected]
transitions:: {"": ["expected"], "expected": ["produced", "validated", "rejected"], "produced": ["validated", "rejected"], "validated": ["produced"], "rejected": ["produced"]}
description:: The stored lifecycle of an artifact row (expected, produced, validated, rejected). Each row only takes the edges of its own lifecycle.

## NN Field Definition: attempt
concept:: Step Run
type:: number
description:: The attempt number of the current claim, 1 for the first try.

## NN Field Definition: outcome
concept:: Step Run
type:: string
description:: The answer the step recorded; for a decision step, the token its `next` edge labels name.

## NN Field Definition: next
concept:: Step Run
type:: string
description:: The slug of the step this one moved to.

## NN Field Definition: inputs
concept:: Step Run
type:: string
description:: The input artifact revisions frozen at claim time: a JSON object mapping artifact slug to its rev.

## NN Field Definition: waiting_on
concept:: Step Run
type:: string
description:: What a waiting step waits on.

## NN Field Definition: failure
concept:: Step Run
type:: string
description:: Why the step failed.

## NN Field Definition: claimed_at
concept:: Step Run
type:: string
description:: When the current attempt was claimed (ISO 8601).

## NN Field Definition: timeout_ms
concept:: Step Run
type:: number
description:: The budget of the current attempt. At most 300000.

## NN Field Definition: holder
concept:: Step Run
type:: string
description:: Who holds the claim, as pid@host. For an engine step it is the process that runs the command, not the server that reports it. A step whose holder is gone is a crash, derived from it; a claim that names neither a holder nor a claim time is broken, never a permanent holder.

## NN Field Definition: result
concept:: Step Run
type:: string
description:: The file the last completed attempt left, domain-relative, for a step that declares one.

## NN Field Definition: result_rev
concept:: Step Run
type:: string
description:: sha256 of that file when the step completed.

## NN Field Definition: evidence
concept:: Step Run
type:: string
description:: The applied change ids a human step observed, such as the verdicts it waited on.

## NN Field Definition: address
concept:: Run Object
type:: address
description:: The object, as model@element. Written once: a run keeps working on the same object.

## NN Field Definition: state
concept:: Run Object
type:: string
description:: The state the run last saw the object in, at the start or the completion of a step.

## NN Field Definition: change
concept:: Run Object
type:: string
description:: The last change applied to the object when the run looked.

## NN Field Definition: action
concept:: Step Request
type:: select
options:: [start, wait, complete, fail]
description:: The action the person asked the runner to record on the step.

## NN Field Definition: step
concept:: Step Request
type:: string
description:: The slug of the step the request names.

## NN Field Definition: base_seq
concept:: Step Request
type:: number
description:: The run's header seq when the request was made. A consumer refuses the request when the run has advanced past it.

## NN Field Definition: reason
concept:: [Step Request, Step Run]
type:: string
description:: On a request, why it was rejected or found stale, as the runner reported it. On a step, why its decision was taken: what the person or the agent said, or the rule that held and the values it read.

## NN Field Definition: status
concept:: Step Request
type:: select
options:: [pending, done, stale, rejected]
transitions:: {"": ["pending"], "pending": ["done", "stale", "rejected"], "done": [], "stale": [], "rejected": []}
description:: The life of a request: pending while nobody consumed it, then done, stale or rejected. A resolved request never returns to pending.

## NN Field Definition: requested_outcome
concept:: Step Request
type:: string
description:: The outcome the person asked for when the request names a branching step.

## NN Field Definition: requested_value
concept:: Step Request
type:: string
description:: The value the person attached to the request, such as who a step waits on or why it failed.

## NN Field Definition: requested_outputs
concept:: Step Request
type:: string
description:: The deliverables a person wrote for the step's file outputs, as one line of JSON: artifact slug -> { "name"?: string, "text": string }. Valid only with action complete; each text is UTF-8 and at most 256 KiB.

## NN Field Definition: kind
concept:: Run Artifact
type:: select
options:: [file, element, changeset]
description:: How the artifact is carried: a file, a model element, or a changeset of several elements.

## NN Field Definition: value
concept:: [Run Artifact, Run Input]
type:: string
description:: Where the artifact is (a path, a model@element address, or a changeset path) or the recorded value of an input.

## NN Field Definition: rev
concept:: [Run Artifact, Run Input]
type:: string
description:: The revision that pins the artifact or input (sha256 for a file, the element's origin change id for an element, or the applied change for a changeset).

# Runs Blueprint

## A blueprint for recording runs of procedures as models with state

## Philosophy

A procedure (the `procedures` bluepriNNt) says what should happen; a run records the state of what is happening in one execution. The two are kept in separate bluepriNNts on purpose: a procedures document is a definition the procedure loaders read, while a run is ordinary kNNowledge, discovered, listed and versioned like any other model.

A run stores state, not a second ledger. Its history is the change log of its own model, like every other model: who moved which step, when, and from what is read from the applied changes, never from an event concept the runner invents.

## Specification

### Concepts

| Concept | Type | Purpose |
|---|---|---|
| **Procedure Run** | `list`, distributed | One run of a procedure, stored as its own instance model under `runs/{slug}/`. Its header: `procedure`, `def_rev`, `params`, `caller` (optional), `seq`, `status` |
| **Step Run** | `list` | One row per step, slug = step slug. Mutable |
| **Run Artifact** | `list` | One row per artifact, slug = artifact slug. Mutable |
| **Run Input** | `list` | One row per recorded input, with its value and revision |
| **Run Object** | `list` | One row per object the run works on: its address, and the state and change the run last saw |
| **Step Request** | `list` | One row per human request that an action be recorded on a step. Append-only in practice: a resolved request is marked, never removed |

### Run Header

The root element of a run carries `procedure` (the address of what runs), `def_rev` (the procedure model's `knowledge_version` the run follows to the end), `params`, an optional `caller`, a `seq` counter and its `status`. The header is mutable while the run is open, except `caller`: it is the address (`<run-id>@<step-slug>`) of the `Step Run` row of the run that called this one, written once when the run starts and never changed afterwards. A run started on its own has no `caller`.

### State, not events

A step's status, attempt, outcome, chosen `next` and frozen `inputs` live on its `Step Run` row; an artifact's `kind`, `value`, `rev` and `status` live on its `Run Artifact` row. There is no event concept: everything the runner would have logged as an event is either a row field (state) or a change (history).

`procedure_start` writes one atomic changeset: `add_model`, the header, and one `add_element` per step and per artifact. Either the whole run exists or none of it does.

### Requests, not writes

A person driving a run from the console cannot write the run: only the runner does. What a person records is a `Step Request` — one row named with a slug, carrying the `action` it asks for, the `base_seq` it asked at, and the outcome or value the action needs. A request moves nothing by itself; a run's derived status is identical with or without one.

`procedure_record` consumes a request by id: it plans exactly the action it names, then records the action and marks the request `done` in the same atomic changeset. A request whose `base_seq` no longer matches the run's `seq` is `stale`, one the planner refuses is `rejected` with the planner's reason, and neither is ever deleted. The queue is therefore both the human's intent and the record of what happened to it.

A `complete` request may carry `requested_outputs`, the deliverable the person wrote for each `file` output of the step, stored as one line of JSON (`{ "<artifact-slug>": { "name"?: string, "text": string } }`). It is valid only with `action: complete`, and each text is UTF-8 of at most 256 KiB. The runner validates every entry before writing anything — the slug is an output of the step being completed, its artifact is a `file`, its text is a string within the limit — and rejects the request with `INVALID_OUTPUT` otherwise. `procedure_record` accepts the same map as its `outputs` argument, through the same path.

`procedure_pending` lists that queue. Closing a run stays out of reach of a request on purpose: `finish` and `cancel` need `close_model`, which is a runner decision and not a requested action.

### Concurrency

Every runner changeset holds the header's `seq: n -> n+1` with `from: {seq: n}`, so any concurrent write to the same run conflicts the whole changeset. A step claim and completion also guard the step's `status` and `attempt`, so a late completion from an older attempt conflicts (the fence). `action=run` writes its claim before the command executes, with the pid of the child that runs it as the holder, so a second caller finds the step claimed instead of running the same command twice. A process that dies between claim and completion leaves `active`; the step is derived as crashed from its `holder`, and the next caller records `active -> failed` and may retry. A command parameter carrying shell syntax is refused (`UNSAFE_COMMAND`) before anything runs. A conflict whose guarded change is this run's header `seq` is reported as `RUN_BUSY`, the signal to re-read and retry.

### Accepting a grown definition

`action=rebase` is the one call that accepts a definition revision the run was not pinned to. A definition that grew while the run was open names steps and artifacts the run has no row for, so the rebase writes their `Step Run` and `Run Artifact` rows in the same changeset as the new `def_rev`: without one, every later action on them addresses nothing. A row the run already has is never touched.

### Loops

A procedure may loop back to an earlier step when the loop is guarded: a decision step chooses the branch into it (an edge label on its `next`), and its other branches leave it. Completing the step whose `next` is a step the run already walked takes the loop's back-edge: one changeset puts that step and every step walked from it up to the completing one back to `pending`, keeping each row's `attempt`, so the next start counts on from it, and puts every output of those steps that was `validated` back to `produced`; the fold reports those outputs stale until their producer runs again. The loop is bounded: when the step it returns to already took its `max_attempts` (3 when the procedure declares none), the back-edge is refused with `LOOP_LIMIT` and nothing is written, so the actor fails the step or takes another branch. The same limit is checked where the choice is made: a decision whose chosen branch can only lead back to a loop target that already took its `max_attempts` is refused with `LOOP_LIMIT` at the decision itself, so the run is never sent into a branch it cannot leave. A step that declares a required output completes only when it recorded that output itself; an artifact another producer validated earlier (the first draft, before a loop's revise step) does not satisfy it, so every pass of a loop records its own output.

### Artifacts

- A `file` artifact is a hash-verified reference, not frozen bytes: a file changed after it was recorded is detected (its rev no longer matches, so dependents go stale), not prevented.
- An `element` artifact's `rev` is the element's origin change id, computed by the runner.
- A private run output is a `file` artifact a person wrote in the console (`requested_outputs`). The runner writes it to `runs/<run>/outputs/<slug>/<name>`, where `name` is a basename of `[A-Za-z0-9._-]` (anything else becomes `-`, no leading dots) defaulting to `<slug>.md`, right before the atomic commit that completes the step, and removes it if that commit does not apply. The same changeset sets the artifact row `validated`, with that domain-relative path as `value`, its sha256 as `rev` and the completing step as `step`, so the step's required-output gate counts it as recorded by that step. Nothing is written outside `runs/<run>/` and `changes/`; publishing the output where the procedure declares it is a later decision of the person.
- A `changeset` artifact is a multi-element output whose `value` is the changeset path: `produced` while it is proposed, `validated` when it is applied, `rejected` when it is rejected.

### Objects

A procedure that declares objects has one `Run Object` row per object, written when the run is given the object. The row never decides anything about the object. A step records what it found when it starts; if the object is in another state when the step completes, and neither this step nor a run it called moved it, the completion is refused (`OBJECT_STATE_CHANGED`) and the run reads as blocked. The state a completion gives to an object is part of the changeset that completes the step, so the two never disagree.

### Closing

After its terminal `status`, the run is closed with the `close_model` change; a closed run accepts no further write.

A closed run is a record, so it can be cited as evidence (`<run id>@<step-slug>`), like a source; an open run cannot (CITATION_NOT_CLOSED). The run context a step's changesets carry (`run:: <run-id>@<step-slug>`) is what makes "what did this step produce" a run-scoped read of the change log.

## Procedure Run

### Summary
The header of one run of a procedure: what runs, the definition revision it follows, its parameters, the step that called it when there is one, its write counter and its status.

### Description
A Procedure Run is the root element of a run's instance model, stored under `runs/{slug}/`. It carries `procedure`, `def_rev`, `params`, an optional `caller`, `seq` and `status`. Only the runner writes it: `procedure_start` creates it, every runner changeset moves `seq` by one, and `close_model` closes it after a terminal `status`.

### Methodologies
**State Machine Execution**
A run is a state machine over its steps; the header holds the state, the change log holds the history.

**Optimistic Concurrency**
The `seq` guard makes every concurrent write to the same run conflict instead of interleave.

### Prompts
`Start a run of this procedure with these parameters.`
`Show the state of this run and what it is waiting on.`
`Accept the grown definition for this open run.`

## Step Run

### Summary
One row per step of the procedure: its status, attempt, outcome, chosen next step and frozen inputs.

### Description
A Step Run is the mutable state of one step in one run; its slug is the step slug. The runner claims it, completes it or fails it, and a loop back-edge puts it back to `pending` while keeping its `attempt`. A person never writes it: a person records a Step Request instead.

### Methodologies
**Fenced Claims**
A claim and its completion guard `status` and `attempt`, so a late completion from an older attempt conflicts.

**Bounded Loops**
`max_attempts` bounds every loop; a back-edge past it is refused with `LOOP_LIMIT`.

### Prompts
`Which step of this run is active, and who holds it?`
`Complete this step with this outcome.`
`Why was this step refused?`

## Run Artifact

### Summary
One row per artifact of the procedure: its kind, value, revision and verification status.

### Description
A Run Artifact records what a run produced or consumed; its slug is the artifact slug. A `file` artifact is a hash-verified reference, an `element` artifact's `rev` is the element's origin change id, and a `changeset` artifact follows its changeset from `produced` to `validated` or `rejected`. A changed source makes its dependents stale.

### Methodologies
**Content Addressing**
An artifact's `rev` is a hash or a change id, so staleness is detected rather than prevented.

**Provenance Tracking**
The completing step is recorded on the row, so a required-output gate counts only outputs that step recorded itself.

### Prompts
`List the artifacts this run produced and their status.`
`Which artifacts went stale after this source changed?`
`Where is the output this step wrote?`

## Run Input

### Summary
A computed or entered input the run recorded, with its value and revision.

### Description
A Run Input is one row per input name. It freezes what a step read when it ran, so a later change to that input is detectable against the recorded revision instead of silently altering the run.

### Methodologies
**Input Freezing**
A step's inputs are recorded at the moment it runs, which makes a run reproducible and its staleness explicit.

### Prompts
`Which inputs did this run record?`
`Has any recorded input changed since the run read it?`

## Run Object

### Summary
An object the run works on, and what the run last saw of it.

### Description
A Run Object names one object of the domaiNN as the procedure names it. The object keeps its own data, state and files; the row keeps its address and the state and change the run found, which is how a run notices that somebody else moved it.

### Methodologies
**Optimistic Concurrency**
Nothing is locked while a run works on an object: the run compares what it saw with what it finds.

### Prompts
`Which objects does this run work on?`
`Did anyone move this contract while the run was open?`

## Step Request

### Summary
One row per human request that an action be recorded on a step: intent, never state.

### Description
A Step Request names the `action` a person asks for, the `base_seq` they asked at and what the action needs (`requested_outcome`, `requested_value`, `requested_outputs`). It moves nothing by itself: `procedure_record` consumes it, records the action and marks it `done` in one changeset, or marks it `stale` or `rejected`. A request is never deleted, so the queue is both the intent and its record.

### Methodologies
**Command Queue**
A person writes intent; only the runner turns intent into state.

**Stale-Request Detection**
A request whose `base_seq` no longer matches the run's `seq` is marked `stale` rather than applied to a run that moved.

### Prompts
`List the pending requests on this run.`
`Record the request this person made in the console.`
`Why was this request rejected?`

## Template

### Level 3 Run Template

```markdown
---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: runs
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/runs/spec_NN.md"
blueprint_version: "V_0-13-0"
status: active
---

# NN index

* [[Procedure Run]]
  * [[Step Run]]
  * [[Run Artifact]]

# NN Procedure Run

## NN Procedure Run: <title>
procedure:: <model>@<element>
def_rev:: <version>
params:: {json}
seq:: 1
status:: open

# NN Step Run

## NN Step Run: <step name>
slug:: <step-slug>
status:: pending
attempt:: 0

# NN Run Artifact

## NN Run Artifact: <artifact name>
slug:: <artifact-slug>
kind:: file
status:: expected
```
