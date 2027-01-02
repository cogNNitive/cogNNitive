---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-15-0"
title: "Procedures Blueprint"
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: true
  graph_edge:
    enabled: false
  sequence:
    enabled: true
viewers:
  - id: "guided-procedure"
    view_type: "fsm-stepper"
    target_concept: "Step"
    label: "Guided Procedure Run"
    icon: "play-circle"
nature:
  structure: catalog
  ownership: derived
  role: procedure
---

# NN index

* [[Procedure]]
  * [[Step]]
* [[Artifact]]
* [[Tools]]
* [[Roles]]

# NN Concept Definition

## NN Concept Definition: Procedure
icon:: workflow
type:: list
color:: teal
weight:: 110

## NN Concept Definition: Step
icon:: list-ordered
type:: list
color:: blue
weight:: 100

## NN Concept Definition: Artifact
icon:: package
type:: list
color:: orange
weight:: 80

## NN Concept Definition: Tools
icon:: wrench
type:: list
color:: orange
weight:: 70

## NN Concept Definition: Roles
icon:: users
type:: list
color:: green
weight:: 60

# NN Field Definition

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
description:: Open vocabulary ad-hoc tags and classification labels.

## NN Field Definition: complexity
concept:: *
type:: number
widget:: scale
widget_config:: {"min": 0, "max": 100, "step": 5}
description:: Relative complexity score (0-100 scale, step 5).

## NN Field Definition: category
concept:: Procedure
type:: select
options:: [ingestion, transformation, audit, reporting, custom]
description:: Functional classification of the procedure workflow.

## NN Field Definition: summary
concept:: Procedure
type:: string
description:: Mandatory concise summary of the workflow intent and transformation steps.

## NN Field Definition: short_name
concept:: Procedure
type:: string
description:: Mandatory compact label: two to five words, at most 60 characters, no trailing period. It is the name a list, a run header and a step that calls this procedure show. Nothing derives it: a Procedure without one is an authoring defect, and `title`, the slug and the file name never stand in for it.

## NN Field Definition: receives
concept:: Procedure
type:: string
description:: The objects a run works on and is started with, as a list of name: Concept (receives:: [client: Client]). Steps name them as @client. A name is unique among the objects, steps and artifacts of the procedure.

## NN Field Definition: creates
concept:: Procedure
type:: string
description:: The objects the procedure brings into being, as a list of name: Concept (creates:: [contract: Contract]). The step that has one as output gives its address when it completes, and the run keeps working on that object.

## NN Field Definition: step_type
concept:: Step
type:: select
options:: [task, decision, event]

## NN Field Definition: next
concept:: Step
type:: string
description:: Step or steps that may follow, as @slug addresses. A single successor is next:: @x. A decision lists one labelled edge per successor as an inline list, next:: [approve → @publish, decline → @rework] (-> is accepted for →); the run records the label of the edge it took. A label is an outcome token (a word the deciding step can produce) or an artifact guard (@draft-doc validated → @publish), which lets the edge open only once that artifact is validated. A step with more than one successor labels every edge. The guard lives on the edge, never on the target step: there is no condition field. A decision with executor:: engine and no command is taken from the data: each label is a condition over an object of the procedure, tried in order, and the last one is else (next:: [contract.amount > 10000 → @authorize, else → @send]).

## NN Field Definition: fills
concept:: Step
type:: string
description:: Fields of an element artifact the step fills, as a list of @artifact.field entries (fills:: @channel-profile.account, @channel-profile.query). The artifact must be kind element and an output of the step. The runner exposes each field with its element address and current value; the values are drafted in the console and sent in one changeset together with the step's complete request, which is refused while a listed field is empty.

## NN Field Definition: decision
concept:: Step
type:: string
description:: Question a decision step asks; its answer is the outcome the run records.

## NN Field Definition: command
concept:: Step
type:: string
description:: Shell command an engine step runs; {slot} placeholders take the run's parameters.

## NN Field Definition: call
concept:: Step
type:: string
description:: The procedure this step runs as a sub-procedure: the slug of the called document's Procedure element, which a document of the same procedures folder declares; `<package>/<slug>`, the slug of a Procedure element a document of another installed bluepriNNt package declares; or {slot} naming a procedure slot that a scope fills. A file name is not a procedure identity: renaming or moving the document keeps the call. A run of the calling procedure does not walk the called one: the actor starts a run of it, and the console opens it.

## NN Field Definition: executor
concept:: Step
type:: select
options:: [human, agent, engine]
description:: How the step runs: performed by a person (human), by an agent (agent, the default for a step that declares none) or by the runner executing command (engine). Who answers for the step is the step-roles matrix.

## NN Field Definition: input
concept:: Step
type:: string
description:: What the step needs before it starts. An object of the procedure in a state (@contract draft; several states of one object mean any of them), one of its fields with a value (@contract.document) or the object itself (@contract). The result of an earlier step (@audit.result). An internal @artifact handoff produced by a prior step, or an external resource ({slot}, path, or model@element address) frozen into a Run Input row at execution time.

## NN Field Definition: output
concept:: Step
type:: string
description:: What the step leaves. An object in a state (@contract revised), one of its fields with a value (@contract.document) or the object itself, labelled with an outcome when it depends on it (output:: [approve → @contract revised, change → @contract draft]); or the @artifact slugs it produces. The state changes in the changeset that completes the step.

## NN Field Definition: result
concept:: Step
type:: string
description:: A working file that belongs to no object. A bare name is kept with the run, one file per attempt; a name with a / is a path in the domaiNN. The step does not complete without it, and a later step reads it as @step.result. {result} in command is its path.

## NN Field Definition: deadline
concept:: Step
type:: string
description:: How long the step may stay open from its start, in hours, days or weeks (36h, 14d, 2w). Passing it is reported and changes nothing.

## NN Field Definition: output_status
concept:: Step
type:: string

## NN Field Definition: tool
concept:: Step
type:: reference
target_concepts:: [Tools]
description:: The Tools element the step uses. It never sets how the step runs: that is executor.

## NN Field Definition: kind
concept:: Artifact
type:: select
options:: [file, element, changeset]
description:: What the artifact is: a file on disk (default), an element in a domain model, or an applied changeset.

## NN Field Definition: at
concept:: Artifact
type:: string
description:: Declared path or address for the artifact; {slot} placeholders take the run's parameters.

## NN Field Definition: verify
concept:: Artifact
type:: string
description:: How the artifact is checked: file:<glob>, element:<address>, command:<cmd> or human. Defaults from kind and at.

## NN Field Definition: required
concept:: Artifact
type:: boolean
description:: Whether a run must produce the artifact when its producer is on the walked path (default true).

## NN Field Definition: scope
concept:: Roles
type:: select
options:: [internal, external]

# NN Matrix Definition

## NN Matrix Definition: step-roles matrix
source:: Step
target:: Roles
values:: [Responsible, Accountable, Consulted, Informed]

## NN Matrix Definition: step-tools matrix
source:: Step
target:: Tools
values:: [Uses]

## NN Matrix Definition: step-artifacts matrix
source:: Step
target:: Artifact
values:: [Creates, Modifies, Validates, Reviews]

# Procedures Blueprint

## A blueprint for modeling procedure catalogs and structured workflows with sequenced steps, roles, artifacts, tools, and RACI matrices

## Philosophy

The Procedures Blueprint operates on two complementary tiers:
1. **Header (Procedure)**: Every procedure document holds exactly one `Procedure` element, its header. Its `short_name` is the label a list, a run header and a caller show for it, and its `summary` and `category` are what the derived procedure catalog shows, so an agent can route by summary without opening the steps (progressive disclosure). Its inputs and outputs are derived from its steps, never declared in the header.
2. **Steps (Step, Artifact, Tools, Roles)**: The `Step` elements nest under the header and are linked by `next`; artifacts, tools and the RACI matrices describe what each step consumes, produces, uses and who answers for it.

## Specification

### Concepts

| Concept | Type | Purpose |
|---|---|---|
| **Procedure** | `list` | The header of one procedure document: short name, summary and category, with its inputs and outputs derived from its steps. Exactly one per document |
| **Step** | `list` | A step of the procedure, nested under its `Procedure` header (`### NN Step:`) and ordered by `next` |
| **Artifact** | `list` | Deliverables or data produced by procedure steps |
| **Tools** | `list` | Software or hardware used to execute procedure steps |
| **Roles** | `list` | Functional roles with accountability scope (internal/external) |

## Template

### Level 3 Procedure Document Template

A procedure document holds one `Procedure` header and nests its steps under it. The procedure catalog is derived from the headers of every procedure document; no catalog document is written by hand. Every header declares its `short_name`. A header with no steps is a declared procedure: it is listed with its `short_name` and `summary`, and starting a run of it is refused with `PROCEDURE_NOT_IMPLEMENTED`. A procedure an agent skill carries out is one `executor:: agent` step whose `tool` names that skill as a `Tools` element.

```yaml
---
level: 3
parent_spec:
  name: "procedures"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "<Procedure Name>"
---

# NN Procedure

## NN Procedure: Review a Draft
slug:: review-a-draft
short_name:: Review a draft
category:: audit
summary:: Reviews one draft and either publishes it or sends it back.
Covers one draft from the moment it is written to the moment it is published or returned.
It does not cover writing the draft, and it does not cover revisions made after publication.
It starts when a draft exists at the path its author declared.

### NN Step: Write the draft
slug:: draft
next:: @review
output:: @draft-doc
Write the draft at the declared path.

### NN Step: Review the draft
slug:: review
step_type:: decision
decision:: Approve the draft?
executor:: human
next:: [approve → @publish, decline → @rework]
```

### Running a Procedure

A procedure is run by the procedure runner, which records each run as a `runs` instance model and derives the run's state from its events; a run never writes the procedure definition.

- **Parameters.** The procedure's frontmatter `slots` are the run's parameters: a required slot must be given when the run starts, and a slot's `default` applies otherwise.
- **Steps.** A run walks every Step of one procedure document, starting at the one step with no incoming `next`; a run never addresses part of a document. Every Step carries a `slug::`: run events reference steps by slug. `next` names the following step; a decision step (`step_type:: decision`) asks its `decision` question and lists several `next` targets, each edge labelled with the outcome (or artifact guard) that takes it; a step whose `input` artifact is not yet validated cannot start, and a step with `fills` cannot complete while a listed field is empty.
- **Calls.** A step with `call` runs another procedure as a sub-procedure: `call:: review-a-draft` names the Procedure slug of a document of the same folder, `call:: sources/ingest-document-sources` names the Procedure slug of a document the installed package `sources` ships (the package and the slug are the identity, never the file, so the call survives renaming or moving the document inside that package), and `call:: {post_step}` names a procedure slot, so the scope decides which procedure is called. The run of the calling procedure records the step like any other; the called procedure has its own run.
- **Executors.** `executor` says how a step runs: `human`, `agent` (the default) or `engine`, which runs `command` with the slots substituted. `tool` never sets it. Who performed each attempt is recorded by the run as the author of that attempt's changeset.
- **Artifacts.** An artifact declares `kind` (`file`, `element`, `changeset`), its output location `at` (with `{slot}` substitution), and its check `verify` (which defaults from `kind` and `at`). Every `Artifact` MUST be produced by at least one `Step` (`output::`); unproduced `Artifact` elements fail graph validation. A step's `output` artifacts declare `verify`, and `required:: false` exempts an optional one.
- **Objects.** A procedure that declares `receives` or `creates` works on objects of the domaiNN: elements with their own fields, states and files. The state belongs to the object, never to the run. A step that reads `@contract draft` does not start in another state, and one that leaves `@contract revised` moves the contract when it completes; the bluepriNNt of the contract still decides whether that transition is allowed, and when it asks for a person, a person makes it in the console. A run whose object was moved by somebody else stops and says so.
- **Automatic steps over objects.** A step with `executor:: engine` and no `command` decides by rule when it is a decision, and otherwise renders its one `@object.field` from the template that file field declares.
- **Derived inputs and outputs.** A procedure declares no input and no output in its header. Its **inputs** are every external resource (`{slot}`, source path, or `model@element` address) its steps read as `input` (and any unproduced legacy `@artifact` names if present during validation), plus the parameter slots a run must supply; its **outputs** are every artifact its steps declare as `output`, split into **final outputs** (no step of the procedure consumes them) and **intermediate handoffs** (one step produces one and another reads it as `@artifact`). External inputs are frozen into `Run Input` rows (`value` + `rev`) rather than `Run Artifact` rows. The procedure graph derives both, so a step that gains or loses an artifact or external input moves the procedure's contract with it. A procedure with no steps has no inputs but its slots, and no outputs.

### Step Body Prose

A Step element's fields are its contract; the Markdown under them is its body, and the body is the only part of a procedure that no field constrains. Two readers consume it: a person reading the procedure as documentation, and an agent executing it as an instruction. Nothing here is validated. These are the defaults of a shared style, and a body that departs from one on purpose is doing its job, as long as it says why.

**Three invariants.** These hold without exception, because each one is objectively adjudicable.

- **One mood per sentence.** A sentence either states a fact or gives an instruction. A body that alternates between the two inside one sentence leaves the reader unable to tell which half is the instruction.
- **No positional references.** `read_knowledge` returns bounded slices, so "the table below" or "the previous section" resolves to nothing in the reader's context. Name the element or the field.
- **The body never contradicts a field.** A body may restate a field; it may not disagree with one. `input`, `output`, `tool`, `executor`, `next` labels and `fills` are the contract, and prose never overrides them.

**Seven defaults.** Each carries the reason it exists. Depart from one when that reason does not apply to your step, and say why in the body or the commit.

- **The element decides the mood.** The `Procedure` header documents: third person, what the procedure covers, what it does not cover, and what triggers it. It states the trigger as a sentence of its own, never as a labelled line such as `It starts when:`. A step performed by `human` or `agent` instructs: it opens with the verb the actor performs. An `engine` step describes: nobody executes it, the command does, so the body states what running that command establishes instead of ordering a person to do it. When no field expresses why a step is optional, open the body with `Optional:`; a precondition is declared by `input::`, and one that no artifact can express goes in the body as a `Precondition:` sentence.
- **A decision step states criteria.** Its `decision` field asks the question, and the body makes each answer checkable. A command the decider must run first belongs in a step of its own, not inside the question.
- **A body does not restate a field.** Repeating `output` or `tool` in prose creates a second source of truth, and the two drift. Restate one when the reader cannot see the fields at all — an exported runbook — and say that is why.
- **A body does not restate the grammar.** When a step applies a rule the blueprint already defines, cite the field definition instead of re-explaining it: an explanation that lives in two places ages in one.
- **Context before action, action before result.** A reader needs to know where the work happens before what to do, and the action before its consequence. A result that must follow the action stays in that action's paragraph.
- **Name the effect of a command, not the command.** `command` already carries the command. The body says what running it establishes, so the step still reads without running it.
- **One phrase names the performer.** A body that says who performs the work says it as `performed by <actor>`. `<actor>` comes from the fields: `executor` gives the kind (`a person`, `an agent`, or, for `engine`, the command itself), and a Responsible role of the `step-roles` matrix names it when the matrix assigns one. It is prose, never a labelled line such as `Performed by:`. A body never invents a second vocabulary for the same actor (`the user`, `the AI`, `you`). A reader would then have to decide which of the two is the contract.

**Two measured limits.** Borrowed from ASD-STE100 Simplified Technical English, because they are the only rules here that a linter could check without judgement.

- **One instruction per sentence.** Two actions in one sentence become two steps, or two sentences.
- **Twenty words per procedural sentence, twenty-five per descriptive one.** A sentence that needs more is carrying two ideas.

### Usage Procedure

Every blueprint that ships procedures (any `*_NN.md` under its `procedures/` tree) MUST also ship a file named `usage_procedures_NN.md` there — its "how to use this blueprint" guide. It is an ordinary procedure (consumed by a human as a stepper in the console and by an AI agent as an executable Step sequence) whose steps walk from an empty model to a useful one, and it pins this `procedures` blueprint as its parent. Blueprints with no `procedures/` tree are exempt.

The convention is by file name, not frontmatter, so it never collides with the template-immutability guard (which exempts everything under `procedures/`). It is enforced by `scripts/check-usage-procedure.mjs` (a `verify.js` step).

# Concept Guidance Documentation

## Procedure

### Summary
The header of one procedure document: its short name, summary and functional category, with the inputs and outputs its steps derive.

### Description
A Procedure is the header of a procedure document, and every procedure document holds exactly one. It names a standard operating procedure (SOP), a repeatable transformation routine, a verification pipeline or a governance checklist. It captures its functional domain through `category` (ingestion, transformation, audit, reporting, custom), while what it consumes and what it delivers come from its steps: the inputs are the artifacts no step of the procedure produces plus the parameter slots, and the outputs are the final deliverables and the intermediate handoffs its steps declare. No header field repeats them, so the contract cannot drift from the steps. Its mandatory `short_name` is the label a list shows for it, and its `summary` is what the derived catalog shows. Its body documents the procedure; its steps are the `Step` elements nested under it. Who answers for the procedure and its steps is the `step-roles matrix`.

### Methodologies
**Standard Operating Procedure (SOP) Framework**
Defines standard procedural sequences to ensure consistency, regulatory compliance, and operational repeatability across technical and business workflows.

**ITIL Service Transition & Operational Procedures**
Aligns operational routines with lifecycle management, change governance, and quality verification gates.

**BPMN Workflow Modeling**
Structures procedure categorization and I/O contracts into clean business process models for human and automated agents.

### Prompts
`Define a structured procedure catalog entry for our verification gate.`
`Specify the required inputs and expected deliverables for the release workflow.`
`Categorize all workspace procedures and map their execution owners.`
`Write the summary an agent reads to decide whether this procedure applies.`
`Write the short label a list shows for this procedure.`

---

## Step

### Summary
One step of a procedure: a task, a decision gate or an event, nested under the document's Procedure header.

### Description
Step represents one step of a procedure: a task, a decision gate or an event, nested under the document's `Procedure` header. The document is the container, so a step never names its parent. Each Step element defines its operational character through `step_type` (task, decision, event), establishes execution ordering via `next` (labelled edges), enforced preconditions via `input`, and element fields to fill via `fills`, links consumed inputs and produced outputs via `input` and `output`, and associates execution tooling via `tool`.

### Methodologies
**Hierarchical Task Analysis (HTA)**
Decomposes complex operational processes into a hierarchy of sub-goals, tasks, and sequential steps.

**Finite State Machine (FSM) Execution**
Models procedure progression as discrete states transitioning based on evaluated conditions, events, and task completion.

**Value Stream Mapping (VSM)**
Visualizes sequential procedure steps to identify bottlenecks, redundant handoffs, and optimization opportunities.

### Prompts
`Decompose this multi-step procedure into structured Step items.`
`Define conditional branches and decision gates for the workflow.`
`Link input and output artifacts to each granular step.`
`Construct an end-to-end step sequence using next references.`

---

## Artifact

### Summary
Tangible deliverables, structured models, reports, or data assets consumed and produced by procedural steps.

### Description
Artifact represents any physical or digital deliverable produced during procedure execution. Artifacts are linked to producing Step elements via `output` (and intermediate handoffs via `input`), and mapped against tasks through the `step-artifacts matrix` (Creates, Modifies, Validates, Reviews). External inputs read by steps without being produced are referenced directly on `Step.input` and frozen as `Run Input` records at execution time.

### Methodologies
**Deliverable-Oriented Planning**
Focuses workflow design on concrete, verifiable outputs rather than open-ended activities.

**Artifact Lifecycle Management**
Tracks the state transitions of artifacts (draft, in-review, approved, published, archived) across procedural milestones.

**Configuration Management (CM)**
Ensures all procedural inputs and outputs maintain traceable versions and baseline integrity.

### Prompts
`Identify all artifacts produced and consumed by this operational workflow.`
`Map procedural deliverables against RACI roles and validation steps.`
`Define artifact quality criteria and expected output formats.`

---

## Tools

### Summary
Software platforms, CLI utilities, AI agents, or physical instruments used by roles to execute procedure steps.

### Description
Tools defines the operational instruments, automation scripts, compilers, editors, or external platforms employed during the execution of procedural steps. Tools are referenced directly in Step elements via `tool` and mapped across tasks in the `step-tools matrix` to ensure capability readiness and toolchain compatibility.

### Methodologies
**Toolchain Integration Matrix**
Maps operational requirements to software tooling and execution automation capabilities.

**Capability-Based Tooling Assessment**
Evaluates tool suitability, integration contracts, and automation maturity for workflow execution.

### Prompts
`Catalog the tools and scripts required for each step in this procedure.`
`Map tool dependencies across our automated and manual workflows.`
`Identify opportunities to automate manual steps with dedicated CLI tools.`

---

## Roles

### Summary
Functional roles, actors, or automated agents responsible for executing, reviewing, or overseeing procedural tasks.

### Description
Roles defines the organizational positions, actor profiles, or automated agent types participating in procedure execution. Each role specifies its organizational boundary through `scope` (internal, external) and is mapped against procedure steps in the `step-roles matrix` using standard RACI values (Responsible, Accountable, Consulted, Informed).

### Methodologies
**RACI Governance Framework**
Clarifies organizational responsibility and decision rights across procedural steps.

**Role-Based Access & Execution (RBAC)**
Aligns procedural execution permissions and accountability with functional roles.

### Prompts
`Define the RACI assignments for each step in this workflow.`
`Identify internal and external roles required for procedure governance.`
`Clarify accountability and approval gates for critical workflow decisions.`

