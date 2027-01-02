# Decision: objects with state, worked on by procedures

Date: 2027-01-01
Status: accepted (2027-01-02; maintainer decisions N1–N25 settled in a grill-me)
Spec: phase 1 is the `object-lifecycle` delta spec; each later phase writes its own (§7)

Implementation follows the phases of §7. It supersedes the parts of [`procedure-templates`](procedure-templates.md) listed in §6.

## 1. Problem

The present mechanism works, but it is hard to hold in the head, and it misplaces state.

- "Artifact" has three definitions: the element a procedure declares, the row a run keeps, and the
  retired catalog concept the Artifacts bluepriNNt still defines.
- A step can require an artifact to be `validated`. It cannot require a contract to be `revised`:
  the state belongs to the run's row, not to the thing being worked on.
- `call` starts another run but passes nothing to it and gets nothing back. Completing the calling
  step without a completed child only warns (`CALL_NOT_RUN`).
- A rendered document stays among the private outputs of its run. Publishing is a separate action
  after the run closes, its first version is not `V_1-0-0`, and its change does not cite the template.
- The same fact is declared more than once (`output` and the `step-artifacts` matrix, `tool` and the
  `step-tools` matrix).

## 2. The model

| Piece | What it is | What carries it |
|---|---|---|
| **Object definition** | Fields, parts, references, states, files | A Concept Definition |
| **Object** | One instance: data, state, history | An element, compact or distributed |
| **Artifact** | A file of an object, with versions and an origin | A `type:: file` field of the object |
| **Procedure definition** | The objects it receives or creates, and its steps | A `Procedure` element and its `Step`s |
| **Step result** | A working text or file of one run, not an artifact | The `Step Run` row |
| **Run** | One execution: attempts, decisions, child runs | A `Procedure Run` model |

An object definition is not a new kind of thing. iNNfo already has concepts, nested concepts,
reference fields, `transitions` and file fields. The work is to make procedures use them instead of
a parallel notion of artifact.

The history of an object is derived, never stored: it is the applied changes that target it. Each
change already may carry `run:: <run>@<step>`, and a child run already carries `caller`.

## 3. Maintainer decisions

### Objects

- **N1.** An object is independent of the runs that work on it. Several procedures may work on it.
- **N2.** Each object definition declares its own states.
- **N3.** A state changes through a step or a direct edit. Both are changesets, so both are checked
  against `transitions` and both record who and when.
- **N7.** A subobject is either a **part**, which does not exist without its parent, or a
  **reference** to an independent object.
- **N8.** Parts are normally data without a state. A parent's state never changes by itself. A
  condition on a transition warns and does not block: a person may continue by giving a reason.
  Changing an approved object leaves it approved and shows "changed after approval".
- **N9.** Two runs may work on the same object. The second one stops and reports when the state it
  expected is gone.
- **N21.** Only a person may pass a warning by giving a reason. An agent stops and asks.

### Artifacts

- **N4.** An artifact is a file that belongs to an object. It need not come from a template.
- **N11.** There is one concept for every file. Each version states its origin: `template`,
  `authored`, `edited` or `received`. A step may require an artifact whatever its origin.
- **N10.** When the data changes, the file is not touched and is marked outdated. Regenerating it
  creates a new version.
- **N12.** An artifact has no state of its own. The object is what gets approved.
- **N20.** A `received` or `edited` version stays current until a person confirms its replacement.
- **N23.** A change to a referenced object outdates only the files that used that value, and never
  those of an object in a final state.
- **N24.** A new version of an artifact counts as a change to its object.

### Procedures and runs

- **N5.** A step that is a procedure has its own child run, traceable to the parent run.
- **N6.** A procedure declares the objects it receives and the ones it creates. A parent maps its
  objects to those of the child.
- **N13.** A decision is taken by **rule** over the data, or by **judgement** of a person or an
  agent, who records a reason.
- **N14.** Going back to a step makes a new attempt and keeps the previous one. Attempts may have a
  maximum.
- **N15.** The only parallelism is repeating a step for each object of a list and waiting for all.
- **N16.** Cancelling a run leaves its objects as they are, cancels its open child runs, and reports
  the objects left halfway.
- **N17.** A step declares who performs it (person, agent or automatic) and optionally a role.
- **N22.** A step may wait for weeks. It stays in the inbox, with an optional deadline that only
  warns.

- **N25.** A file that belongs to no object is the **result of a step**. It belongs to the run, later
  steps of that run may read it, and it has no versions and no notices (§8).

### Console and transition

- **N18.** Run and object each have a view, linked to each other, plus an inbox of what waits for you.
- **N19.** Procedure definitions are converted. Existing runs stay as a read-only record.

## 4. Design

### D1. One comparison behind three notices

Each notice asks whether something is no longer what it was at a recorded point.

| Notice | Recorded point | What is compared |
|---|---|---|
| Artifact outdated | The `basis` of its current version | The hash of each value it read |
| Changed after approval | The change that set the current state | Later changes to the object, its parts or its files |
| Run stopped | What the step read when it was claimed | The state of its objects |

Only a state listed in `conditions` vouches for the content it was reached with, so only those states
report "changed after approval". An empty list (`"approved": []`) opts a state in without adding a test. A
draft, a run, and every lifecycle that declares no conditions behave as before.

Notices are computed on read. Nothing writes an "outdated" flag.

- A change in the same changeset as the state change is not "after" it, so receiving a signed file
  and moving to `signed` together raises nothing.
- Moving on to another state with the second notice pending needs a reason too. Otherwise the new
  state would silently hide it.
- An edit made outside a changeset has no change to compare. Existing diagnostics
  (`EDITED_WITHOUT_RECORD`) cover models. For an artifact, the recorded hash no longer matches, and
  the file is shown as edited without a record until someone records it as an `edited` version.

### D2. An artifact is a file field

```
## NN Field Definition: document
concept:: Contract
type:: file
template:: templates@contract-letter
```

- The value is the path of the **current version**. Earlier versions are the history of the field.
- Setting the field is a change to the object, so N24 needs no extra rule.
- Versions are write-once files. The first one is `V_1-0-0`.
- One changeset records the file and moves the field. It carries the origin, the hash and the
  `basis`.
- **`basis`** lists each value that was read and the hash of that value. A hash also catches an edit
  made outside a changeset, and a value that returns to what it was stops being a difference. It is not
  `evidence`: evidence may not cite an open model (`CITATION_NOT_CLOSED`), and a live
  object is an open model. That rule stays as it is.
- For a template, `basis` is the fields the render resolved, plus the template's hash. For an
  `authored` file it is the fields the step declares as input, so the notice is only as precise as
  that declaration.
- An `edited` version keeps the basis of the version it edits. A `received` version has no basis and is
  never outdated.

### D3. Conditions and rules share one small grammar

`<field> <operator> <value>`, with `=`, `!=`, `<`, `<=`, `>`, `>=`, `empty` and `not empty`, joined
only by `and`. A file field also offers `outdated` and `origin`. `all <parts>` applies a test to every
part. There are no functions, no arithmetic and no `or`: a second edge expresses it.

A condition warns; `transitions` still refuses. An undeclared edge is an error in the work, while an
unmet condition is a judgement someone may own.

### D4. Procedure syntax

```
## NN Procedure: Hire a client
receives:: [client: Client]
creates:: [contract: Contract]

### NN Step: Write the contract
slug:: write
executor:: agent
output:: @contract draft
next:: @generate

### NN Step: Generate the document
slug:: generate
executor:: engine
input:: @contract draft
output:: @contract.document
next:: @review

### NN Step: Review
slug:: review
step_type:: decision
executor:: human
max_attempts:: 3
input:: [@contract draft, @contract.document]
output:: [approve → @contract revised, change → @contract draft]
next:: [approve → @large-amount, change → @write]

### NN Step: Large amount?
slug:: large-amount
step_type:: decision
executor:: engine
next:: [contract.amount > 10000 → @authorize, else → @send]
```

- `@object state` names a state, `@object.field` a field or file. `output` naming a data field
  replaces `fills`: the console asks for it, and the step does not complete while it is empty.
- A rule decision is `executor:: engine`. Rules are tried in order and `else` is mandatory.
- `slots` remains for plain values such as a date. Objects are never slots.
- A procedure that returns to the step that creates its object continues with the same object.
- A procedure may declare no objects. Maintenance procedures often will, and their
  steps declare results instead (D9).

### D5. Calls

```
call:: review-report
with:: [report: @contract]
```

- `with` maps each object of the child to one of the parent. It is a reference, not a copy, so
  nothing has to be returned. An object the child creates is mapped the same way.
- The step completes when the child run completes. `CALL_NOT_RUN` stops being a warning. A call that
  may be skipped is preceded by a decision.
- A cancelled or failed child leaves the parent step waiting for a person.

### D6. Repetition

`for_each:: Invoice where period = @closing.period` repeats the step or its `call` once per object.
The list is fixed when the step starts and recorded in the run. The step completes when every item
does. One failed item does not cancel the rest.

### D7. What a run stores

`Procedure Run`, `Step Run` and `Step Request` stay. `Run Artifact` and `Run Input` are replaced by one
`Run Object` row per object: its name in the procedure, its address, and the state and change the run
last saw. A `Step Run` row also keeps the path and hash of its result. Claims, `seq`, request handling and `LOOP_LIMIT` do not change.

### D8. Who counts as a person

"Only a person" (N21) uses the rule `review_gate` already applies: `author_kind: human`, an accepted
origin and a named reviewer. A changeset from the console also carries the console's keyed seal, which
apply verifies. The reason is the `notes` of the change, so no new key is needed. In phase 1 the console is
the only accepted origin for passing a condition or replacing a received or edited version.

### D9. Step results

```
### NN Step: Audit the domain
slug:: audit
result:: findings.md
next:: @plan

### NN Step: Plan the fixes
slug:: plan
input:: @audit.result
```

- `result` is a file name, kept in the run's private folder, or a path in the domaiNN for a file that is
  itself the product, such as a console view.
- `@step.result` reads it. A step slug and an object name of one procedure may not be equal.
- A step that declares a result does not complete without it. A new attempt writes its own file, and the
  earlier one is kept in the private folder. A path in the domaiNN is overwritten and its history is the
  changes that record it.
- Another procedure cannot require a result. A file that others need belongs to an object.

## 5. What changes

| Removed | Replaced by |
|---|---|
| `Artifact` in Procedures, with `kind`, `at`, `verify`, `required` | Objects and their file fields, or a step `result` |
| `Artifact` in Artifacts (the retired catalog) | Nothing: the view is already derived |
| `Run Artifact`, `Run Input` | `Run Object` |
| `fills`, `output_status` | `output` |
| `step-artifacts` and `step-tools` matrices | `input`, `output`, `tool` |
| `step_type:: event` | A step that waits (N22) |
| `publish_render` as a separate action | The step that generates the file |

**Reused as it is:** concepts and nesting, references, `transitions`, changesets and their history,
`run::` and `caller`, claims and concurrency, labelled `next` edges, attempts, `Template` and
`Collection`, the render engines, the console request queue, `review_gate` provenance.

**To build:** `basis` and origin on a change; the three notices; conditions and rules; state and field
references in `input` and `output`; `receives`, `creates` and `with`; `result`; `for_each`; cancelling child
runs; deadlines; the object view and the inbox.

## 6. Effect on `procedure-templates`

- **Kept:** D1 (variables are fields), D2 (`Template` element), D3 (Mustache), D4 (collections).
- **Superseded:** M14 and the publish step. A version is written by its step while the run is open.
  M14 existed because evidence cannot cite an open model; `basis` records the same lineage without
  citing one. What is lost is that a published file always came from a closed run, so an abandoned run
  can leave a version on an object that was never approved. The object's state tells them apart.

## 7. Phases

Each phase is useful alone, ships separately and writes its own delta spec when it starts.

1. **Object lifecycle.** `basis`, origin, versions in a file field, conditions and the first two
   notices. Procedures do not change.
2. **Procedures over objects.** The new definition syntax, step results, rules, `Run Object`, the third notice and
   deadlines. Breaking for procedures and runs.
3. **Composition.** `with`, waiting for the child, `for_each` and cancelling child runs.
4. **Console.** The object view and the inbox.
5. **Removal.** Everything in the left column of §5, once nothing reads it.

### Converting what exists

- This repository ships 29 procedure documents with 186 steps in its bluepriNNts. Test fixtures, the
  separately distributed bluepriNNts and real domaiNNs come on top and have not been counted.
- Open runs are finished or cancelled before their domaiNN is converted. Nothing resumes an old run.
- Reading old runs needs a read-only reader for `Run Artifact` and `Run Input`. It is a tolerance with
  an exit: it goes when no domaiNN in use holds such a run.
- Phase 2 is tried on one real domaiNN before the shipped procedures are converted.

## 8. Why step results exist (N25)

The shipped procedures declare 97 artifacts: 83 files, 11 changesets and 3 elements. 58 are written to
the private folder of the run: reports, lists, plans and manifests such as `audit-findings/findings.md`.
They are not files of any business object, so N12 alone would leave them without a place.

When they are converted, a file becomes a step result unless an object owns it, an element becomes an
object, and a changeset becomes the `output` of the objects it changes.

## 9. Discarded

- **Attachments apart from artifacts.** Two concepts for a file, and a signed contract fits both.
- **An object for each working file** (an `Audit`, an `Import`). Concepts whose only purpose is to hold a
  file.
- **An artifact that belongs to a run.** It brings back the double meaning this proposal removes.
- **A state for artifacts.** Two approvals for the same work.
- **A parent state computed from its parts.** Reviewing the whole is different work.
- **Blocking on an unmet condition.** It pushes people to edit the data to satisfy the rule.
- **Locking an object while a run uses it.** An abandoned run would block it.
- **Free parallel branches.** No case needs them, and joins are the costliest part of a flow.
- **Undoing the changes of a cancelled run.** Another run may already depend on them.
