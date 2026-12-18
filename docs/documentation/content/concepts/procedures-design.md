# Procedures: design and design decisions

This page states the design of the procedures notation: what it is, which decisions were taken, which limits are deliberate, and how it relates to the OMG Case Management Model and Notation (CMMN). It is the document a reviewer attacks.

> **Revision: edge guards replace `condition::`.** The `condition` field no longer exists. A branch is declared on the deciding step and carries its guard on the edge: `next:: [approve → @publish, decline → @rework]` (`->` is accepted), where a label is an outcome token or an artifact guard (`@draft-doc validated → @publish`). A precondition is the step's `input::`: the runner refuses to start a step whose input artifact is not validated. A condition no artifact can express goes in the step body as a `Precondition:` sentence. A step can also declare `fills::` to expose fields of an element artifact for editing while it runs. Sections that describe the `condition` mechanism below are kept as the history of the decision; the model above is the one in force. Old documents migrate with `node skills/nn-update/scripts/migrate-domain.js <domain> --procedure-branches --apply`.

Every statement about behaviour carries its tense, and the tense is the fact. **Today** describes what the code does now, verified against the source at the line named. **In this round** describes what this design changes. A sentence that mixes them is a defect, and a claim about today with no line reference is an opinion.


## 1. The thesis

A procedure answers one question: what has to happen, in what order, and who answers for it. Its order is **a consequence of criteria**, not a separate list somebody has to maintain.

One decision makes the notation different, and it is a design choice rather than a claim about other standards: **judgement is a first-class guard, not a fake boolean.**

A process notation has to express two different things with one syntax: conditions a machine can settle, and conditions only a person or an agent can settle. Forcing the second kind into the first produces a model that says something the process does not mean.

This notation keeps both kinds and says which is which. An LLM is now a real evaluator of the second kind, which is what makes it practical to admit it.

The result is a **formalization gradient inside one file**: a single procedure document carries the guards a linter enforces and the guards an actor judges.


|Guard form|Evaluated by|Example|
|---|---|---|
|Edge label|Evaluated by|Example|
|---|---|---|
|outcome token|The fold, deterministically|`next:: [approve → @publish, decline → @rework]`|
|`@artifact validated`|The fold, on artifact state|`next:: [@validated-model validated → @publish, @other → @wait]`|
|none (single successor)|Nothing: the only edge is taken|`next:: @publish`|

`guardOf(graph, from, to, artifacts)` (iNNfo/packages/nn-core/src/procedure/fold.ts) reads the label of the edge `from → to` and returns `none`, `outcome` or `artifact`; there is no prose variant. What used to be a prose guard is either an `input::` precondition (enforced) or a `Precondition:` sentence in the step body (documentation).

## 2. The shape

A procedure document holds **one `Procedure` header** and nests its **`Step` elements** under it. The header is what a list, a run header and a caller show; the steps are the plan. The two tiers exist so an agent can route by `summary` without opening the steps: progressive disclosure.

## 3. How a run works, today

These are facts about the code, each with its source. They come first because every decision below depends on them, and because an earlier draft of this page got several of them wrong by describing the design it wanted instead of the engine that exists.

**A failed step blocks the run; it does not fail it.** The fold sets the derived status blocked when the current step is failed, and the Step Run lifecycle declares a failed row going back to active, so the same step can be retried inside the same run. procedure-state offers start on a current step that is not active or waiting. A new run is not the only way to retry. Sources: the fold at lines 150 to 157, the runs spec at line 106, procedure-state at lines 285 to 287.

**A stale output reopens its producer and blocks the close.** A done step whose own output went stale becomes reopened and the walk moves back to it, and canComplete requires no current step, so finish is refused with CANNOT_COMPLETE until the producer runs again. Staleness is not a passive badge: it forces a regeneration inside the same run. Sources: the fold at lines 115 to 121 and at line 174, procedure-record at lines 957 to 962.


**Rebase creates rows and does not validate.** The rebase action adds the Step Run and Run Artifact rows the run lacks and writes the new def_rev. It never reads the graph diagnostics. Structural errors are refused at procedure_start, not at rebase. Sources: procedure-record at lines 885 to 925 and 171 to 179.

**A single successor skips its guard.** chooseNext takes the only target as it stands, without evaluating its condition. A guard on a step that follows exactly one predecessor is never consulted. Source: transitions at line 43.

**Prose is asserted, not evaluated.** holds returns asserted for a prose guard, and a branch is taken only when exactly one target holds. Sources: transitions at lines 12 to 13 and 45 to 46.

**The console shows a prose guard as plain text.** guardText returns the condition verbatim for prose, and the card prints it with no error mark. It does not imply a parse failure, and it does not distinguish prose from an evaluable guard in the card. Sources: render-procedure-stepper at lines 2275 to 2281 and 2612 to 2615.

**A milestone has no semantics of its own.** procedureGraph stores step_type as an optional string and nothing acts on it; validate_procedure has no branch that inspects it; the fold stops at any step whose status is not done. Sources: graph at line 96, validate-procedure at lines 141 to 145, fold at line 68.


## 4. The decisions taken

### D1. The order is the consequence of criteria

`next` names what may follow, and a decision step labels each edge; the run records the label it took. `input` is the entry precondition. No separate routing table, no renumbering when a threshold changes.

*Trade-off:* what a guard on a single-successor step means is limited, since today the fold never consults it (section 3). Accepted and stated rather than hidden: a one-way consequence does not need a guard, and a guard written there is documentation, not control.

### D2. Judgement is a first-class guard

**Superseded.** Prose guards no longer exist: a guard is an edge label the fold can settle, and anything an actor must judge is the body of the deciding step, whose answer is the outcome the run records.

*Trade-off:* not every guard is analysable. What is analysable is exactly the two forms that can be, and section 6 keeps the ambiguity from being silent.

### D3. `executor` decides who judges

`executor` says how a step runs: `human`, `agent` (the default) or `engine`. It also decides who evaluates a prose guard.

An engine cannot judge. It runs a command and reports an exit code, so the labels on an engine step's edges must be tokens its exit codes can produce (`UNPRODUCIBLE_LABEL`).


### D4. One editable matrix, and two derived views

**Today** all three matrices are stored tables in the procedure document: `step-roles`, `step-tools` and `step-artifacts` (see `document_sop_procedures_NN.md` at line 216 and following).

In `step-artifacts` the columns are the Artifact elements and the cells carry `Creates`, `Modifies`, `Validates` or `Reviews` (iNNfo/specs/bluepriNNts/procedures/spec_NN.md:213-216). `Creates` is a cell value, not a column. An earlier draft of this page called it a column and was wrong.

**In this round** only `step-roles` stays a stored matrix in full. The `Creates` cells of `step-artifacts` become a derived view of each step's `output::`, and `step-tools` becomes a derived view of each step's `tool::`. The other three values, `Modifies`, `Validates` and `Reviews`, stay stored, because no field can express them.

So a document after this round holds: a stored `step-roles`, a stored `step-artifacts` carrying only three of its four values, and no stored `step-tools`. That is the exact split, stated so nobody has to infer it.

*Trade-off:* editing the derived rows means editing the step field. Accepted: the field is the source, and two sources on the same fact is how a matrix starts lying.


### D5. No parallelism

The fold walks a single current step. There is no fork, no join, no concurrent branch.

*Workaround:* a coordination step that consumes the branches as inputs and is completed once they are done. The guard for it cannot be a conjunction, because the guard model has none (section 5). It is either an artifact the coordinating step validates, or prose the coordinating actor judges.

*Trade-off:* a concurrent process is modelled sequentially. Accepted: the discomfort is editorial, and it names the coordination point explicitly.

### D6. Failures retry in the same run; there is no compensation

**Today** a failed step blocks the run and the same step can be started again, incrementing its attempt (runs/spec_NN.md:106). What does not exist is a way to undo the work of the steps before it.

*Trade-off:* no saga, no rollback, no compensating action. A run that fails half-way leaves its earlier outputs in place and their dependents visible as stale. Accepted: compensation is an orchestration concern, and its absence removes an entire category of engine complexity. An earlier draft of this page said a failure ends the run and a new run covers the retry; that was wrong about the engine and is corrected here.

### D7. `call` opens its own run

A `call` step names another procedure document; the called procedure gets its own run, recorded as a first-class model and citable as evidence once closed. The caller's run does not walk the called one.

*Trade-off:* no cascade cancellation. If the caller fails, the called run is not terminated. Accepted: the called run is not invisible, it is uncancelled. The exit criterion of section 4.3 does not solve it: an exit criterion stops work inside one run and cannot observe another.


### D8. Staleness reopens its producer and forces a regeneration

**Today** an artifact is a hash-verified reference (a sha256 for a file, the origin change id for an element, the applied change for a changeset), not frozen bytes. When a validated artifact goes stale, the fold reopens the done step that produced it and moves the walk back to it (old.ts:115-121), and the run cannot close until that step runs again (old.ts:174, `CANNOT_COMPLETE` at `procedure-record.ts:957-962`).

The decision this page fixes is therefore not whether staleness acts, but **how it is surfaced**: as a state the run already enforces, never as a modal question asking a person whether to regenerate. The fold decides; the person sees a reopened step.

*Trade-off:* an intermediate artifact regenerated with identical meaning still forces a pass. Accepted: the alternative, silently closing a run over material that no longer matches, is corruption of traceability. An earlier draft of this page called staleness a passive badge and was wrong about the engine.

### D9. Loops are bounded at the back-edge

A loop is legal only when guarded: a decision step chooses the branch into it by a labelled edge, and the other branches leave it.

Taking the back-edge puts the span back to pending with each row's attempt kept, not incremented; the next claim increments it, which is what makes the bound reachable. Every validated output of the span goes back to produced, so the fold reports it stale until its producer runs again.

The bound is enforced at the back-edge: a target that already took its max_attempts (default 3) is refused with LOOP_LIMIT and nothing is written. There is **no** general reachability analysis ahead of time. A narrower pre-check exists: certainLoopTarget follows only chains of a single successor and gives up at any branch, so a decision is refused before choosing a branch only when that branch cannot avoid returning to an exhausted target without passing a choice. A loop whose way back passes a decision is bounded at the back-edge alone.

*Trade-off:* no static guarantee that every loop terminates; termination is enforced at run time. Accepted: a static proof over prose guards is not possible, and claiming one would be false.


### D10. Definition drift is explicit, and rebase accepts it without validating

A run pins the definition revision it follows (def_rev). If the definition changes while the run is open, the run reads drifted until somebody accepts the change with rebase, which writes the rows the run lacks in the same changeset as the new pin. An existing row is never touched.

**Rebase does not validate.** Today it never reads the graph diagnostics (procedure-record.ts:885-925); structural errors are refused only at procedure_start (procedure-record.ts:171-179). So a rebase can accept a definition that a fresh run would refuse. This is stated as a known limit, not as correct behaviour.

*Trade-off:* what rebase does when a definition removes or edits a step a run already has is not resolved and is an open question in section 10.

### D11. Nothing in the notation is versioned into the filename

A procedure document declares knowledge_version in its frontmatter. Slugs are frozen once published. This notation follows the usual iNNfo conventions rather than adding a special case.

## 5. Why the guard model stays at four variants

The temptation is to add a conjunction, a disjunction, or a general when() expression. This design refuses it, and the refusal is load-bearing.

1. **It keeps the fold verifiable at a glance.** The guard has four variants, two of them matched by a regular expression and two absences. Any operator turns the fold into an interpreter.
2. **Every increment of formality in a process standard has produced a vendor subset.** This design takes the opposite trade: a guard may not be formal and still be valid.
3. **The prose guard is the value, not the defect.**

What the two evaluable forms do not settle (ratios, dates, conjunctions) is not claimed to be judgement, and is not pretended to be either. It is prose the actor applies, and D5 shows the cost of needing a conjunction. The claim is narrow: every guard is settled by the machine or by an actor, and the notation says which.


#### 5.1 What a conjunction would cost

D5's coordination step needs a guard true when every branch finished. The guard model has no conjunction. The honest options are three: the coordinating step validates the artifact it produces, the coordinating actor judges in prose, or the modeller adds a step per branch. All three are in this page; none of them is a conjunction, and section 5 says why.

## 6. Validator rules

The rules below are reported by `validate_procedure` in the edge-guard model; the older table that followed this paragraph is replaced by this one. They are reported by **validate_procedure**, which runs the procedure graph diagnostics (alidate-procedure.ts:141-145), not by validate_knowledge alone.

|Code|Severity|Reported when|
|---|---|---|
|`CONDITION_REMOVED`|error|a Step still carries `condition::`; the message names the `next::` label or `input::` that replaces it|
|`UNLABELLED_BRANCH`|error|a step has more than one successor and an edge without a label|
|`INVALID_EDGE_LABEL`|error|a label is neither an outcome token nor `@artifact validated`|
|`UNPRODUCIBLE_LABEL`|error / warning|a label can never be produced: an artifact nobody produces, `waiting` or `failed` on an engine step, or a token no declared exit code maps to|
|`AMBIGUOUS_BRANCH`|warning|one outcome token leads to two different steps|
|`HUMAN_STEP_WITHOUT_FORM`|warning|a person's step asks to enter or choose data but declares no `output::` / `fills::`, so the console has no form for it|
|`DUPLICATE_EDGE`|warning|the same label is written twice towards one step; different outcomes may share a target|
|`INPUT_NOT_ALWAYS_PRODUCED`|error|a step's input artifact is not produced on every path that reaches it|
|`DUPLICATE_FIELD`|warning|a step repeats a `key::` line (two `decision::`); the parser keeps the last|
|`FILE_ARTIFACT_MANY_WRITERS`|warning|a `kind:: file` artifact is an output of three or more steps; model it as an element and `fills::` its fields|
|`INVALID_FILLS`|error|`fills::` names an artifact that is not an element or not an output of the step, or a malformed entry|
|`EVENT_IS_TASK`|error|an event carries executor, command, output or call|

## 7. Correspondence with CMMN

A percentage is not the right instrument, and this page does not publish one. CMMN has no weighted notion of coverage, so any figure depends on a denominator chosen after the fact.

What replaces it is a correspondence: one row per construct, each counted once, each classified the same way by anyone who checks.

**Denominator.** The 18 constructs below. A construct enters the list when a case-management modeller would use it to say something about a case. CMMN model and interchange plumbing (DI, XMI, case parameters, the type system behind a sentry) is not a construct a modeller uses.


|CMMN construct|Status|How this notation carries it|
|---|---|---|
|Case|Implemented today|one Procedure document, one run per execution|
|Case file|Implemented today|Run Artifact rows and frozen Input revisions|
|Case file item|Implemented today|one Artifact, kind file, element or changeset|
|Human task|Implemented today|executor human|
|Process task|Implemented today|call, with its own run|
|Case task|Partial|call opens an independent run: no cascade, no parent-child link|
|Decision task|Implemented today|step_type decision with a recorded outcome|
|Stage|Excluded|no grouping construct; a procedure is flat|
|Milestone|This round|step_type event with an evaluable condition (4.1)|
|Event listener|Partial|a user event is a step prose condition; no timer listeners|
|Discretionary item|Partial|a prose condition, offered to the actor (4.2); it is not skippable, so it only partly matches|
|Planning table and applicability rule|Partial|reported by validation, not enforced at run time (4.4)|
|Entry criterion (sentry)|Partial|condition, in two evaluable forms, but a guard on a single-successor step is never consulted (section 3)|
|Exit criterion (sentry)|This round|exit reaching disabled (4.3)|
|Required rule|Partial|per-artifact required, not per plan item|
|Repetition rule|Partial|max_attempts bounds a guarded loop at the back-edge; there is no repeat-forever rule|
|Manual activation rule|Partial|executor says who performs a step, not whether an enabled item waits|
|Auto-complete rule|Excluded|a run completes when the walk reaches a terminal step; no stage close-out|


Every row is stated in the design or is verifiable in the source; none rests on a resemblance in wording. Stage, Manual activation rule and Auto-complete rule are excluded or partial because an earlier draft called them equivalent and the equivalence did not survive inspection. Entry criterion dropped from equivalent to partial for the same reason: a guard on a single-successor step is never consulted (section 3).

The counts, taken from the table itself rather than written by hand: 6 implemented today, 2 this round, 8 partial, 2 excluded. They total the 18 rows and they are not combined into a score, because a score is what this section exists to avoid.

**What the correspondence does not claim:** CMMN interchange, behavioural equivalence for any partial row, or that these 18 are the only constructs that matter.

## 8. Communication

Written to survive an auditor rather than to win a comparison.


|Capability|This notation|Status|
|---|---|---|
|Sequence and data-driven branching|Yes|Implemented|
|Guarded loops|Yes|Bounded at the back-edge by max_attempts (D9); no static termination proof|
|Parallel fork and join|No|Excluded by D5|
|Compensation, saga, rollback|No|Excluded by D6|
|Timers and SLAs|No|Excluded by D6|
|Multi-instance and per-case fan-out|No|Excluded by D6|
|Retry a failed step in the same run|Yes|Implemented: failed row returns to active|
|Unstructured, ad-hoc work|Prose, judged by the actor|Partial, section 4.2|
|General boolean expressions in a guard|No|Excluded by section 5|
|Sub-procedures|Yes, as an independent run|Implemented, no cascade by D7|
|Roles and accountability per step|RACI matrix, scope|Implemented|
|Artifact contracts|kind, at, verify, required|Implemented|
|Traceability|content hashes, def_rev, drift, citable closed runs|Implemented; rebase does not validate (D10)|
|Write concurrency|seq guard, attempt fence, holder|Implemented in the runner|
|Readable and diffable in git|plain Markdown|Implemented|
|Formal analysis (soundness, deadlock-freedom)|none|Excluded|


Two claims are absent from this section because they were not defensible. Learning curve is not compared: this notation has a header, six step fields that matter, three matrices and nine validation codes, and calling that near zero without a unit is a comparison, not a measurement. Concurrency safety is not compared: those guarantees belong to the runner, and comparing a runner with a notation is a category error.

**The one-line positioning:** this notation keeps the model a plain file that a person and an agent both read, and lets one document carry both the guards a machine settles and the guards an actor judges.

## 9. What this page does not claim

- Not CMMN conformance, and not CMMN interchange.
- Not a replacement for BPMN, CMMN or DMN, and no claim about what those cannot express.
- Not a workflow engine. The fold derives state; it does not orchestrate.
- No formal soundness analysis, and no static proof that a loop terminates.
- No transitive staleness analysis: the fold compares recorded revisions of a producer its inputs, not a dependency graph.

## 10. Open questions for review

1. Does a disabled step block the walk when it is a decision, or does the run continue past it, and who decides?
2. What does rebase do when a definition removes or edits a step a run already walked, given that rebase does not validate at all?
3. Should UNANSWERED_BRANCH become an error once step-roles covers every step, rather than a warning?
4. Is disabled the right terminal status name, or should it reuse cancelled?
5. Does the milestone-in-sequence rule in 4.1 hold for a procedure that needs a fact noticed outside its order?
6. Should a guard on a single-successor step be an error, now that section 3 records that the fold never consults it?

