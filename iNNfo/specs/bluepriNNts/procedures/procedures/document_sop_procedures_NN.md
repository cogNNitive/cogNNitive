---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-7-0"
title: "Standard Operating Procedure: Documenting Procedures in iNNfo"
slots:
  - name: intake
    kind: value
    required: true
    type: select
    label: Description of the process
    description: Choose an existing Markdown brief that explains the process you want to document.
    source: markdown-files
  - name: sop
    kind: value
    required: true
    type: string
    label: Name of the new SOP
    description: Enter a name, not a path. The new SOP will be saved in the procedures folder.
    output: { directory: procedures, suffix: _procedures_NN.md }
---

# NN Procedure

## NN Procedure: Procedure Documentation Lifecycle
slug:: procedure-documentation-lifecycle
short_name:: Document a procedure
category:: transformation
summary:: Transform an unstructured process brief into a validated, runnable Level 3 procedure model with slots, artifacts, branching decisions, and governance matrices.
tags:: [procedure, governance, dogfooding, documentation-lifecycle]

Covers one business process from its intake brief at `{intake}` to a validated Level 3 procedure document at `{sop}`. It does not cover publishing the model or documenting a process whose owner rejects its scope. A run starts when a process owner submits an intake brief.

### NN Step: Scope & Trigger Identification
slug:: scope-trigger-identification
step_type:: task
next:: @scope-approval
input:: {intake}
output:: @procedure-scope-definition
tool:: @ai-agent
executor:: agent
tags:: [procedure, scoping, intake, boundaries]

Read the process intake brief at `{intake}` and extract its goal, boundaries, slots, trigger, and expected deliverables. Write the proposed scope contract to the run outputs for review.

### NN Step: Scope Approval
slug:: scope-approval
step_type:: decision
executor:: human
tool:: @console
decision:: Approve the proposed scope, or reject it and stop this run?
input:: @procedure-scope-definition
next:: [approve → @workflow-step-decomposition, reject → @stop-unapproved-scope]

Record `approve` only after the Domain Operations Lead approves the scope contract. Otherwise record `reject` and leave `{sop}` untouched. This review is performed by the Domain Operations Lead.

### NN Step: Stop for Unapproved Scope
slug:: stop-unapproved-scope
step_type:: task
tool:: @ai-agent
executor:: agent

Record the rejection reason in the run and finish with outcome `failed`. A revised intake brief starts a new run.

### NN Step: Workflow Step Decomposition
slug:: workflow-step-decomposition
step_type:: task
next:: @artifact-tool-attachment
input:: @procedure-scope-definition
output:: @decomposed-step-hierarchy
tool:: @console
executor:: human
max_attempts:: 3
tags:: [procedure, decomposition, fsm-modeling, step-sequencing]

Decompose the process into sequential tasks, labelled decisions, and bounded revision loops. Give each step one actor decision and follow the Step Body Prose rules of the `procedures` bluepriNNt.

### NN Step: Artifact & Tool Attachment
slug:: artifact-tool-attachment
step_type:: task
next:: @raci-governance-assignment
input:: @decomposed-step-hierarchy
output:: @toolchain-dependency-map
tool:: @ai-agent
executor:: agent
tags:: [procedure, data-flow, toolchain-binding, artifact-mapping]

Declare every step output as an `Artifact` with `kind` (`file`, `element`, or `changeset`) and `at` (using `runs/{run}/outputs/` for run-private deliverables). Bind each step to a real `Tools` element and explicit `executor`.

### NN Step: RACI Governance Assignment
slug:: raci-governance-assignment
step_type:: task
next:: @integrity-syntax-verification
input:: @toolchain-dependency-map
output:: @raci-accountability-matrix
tool:: @ai-agent
executor:: agent
tags:: [procedure, raci-governance, role-assignment, matrix-mapping]

Populate functional `Roles` and complete the `step-roles`, `step-tools`, and `step-artifacts` matrices using `Step` row headers where governance clarity adds value.

### NN Step: Integrity & Syntax Verification
slug:: integrity-syntax-verification
step_type:: decision
decision:: Did validate_procedure pass with zero errors on the drafted SOP, does it need revision, or must the run stop?
next:: [valid → @confirm-validated-sop, revise → @workflow-step-decomposition, invalid → @stop-invalid-model]
input:: @raci-accountability-matrix
tool:: @nn-mcp
executor:: agent
tags:: [procedure, verification, mcp-audit, syntax-gate]

Write the drafted procedure to `{sop}` without overwriting an existing model, then call `validate_procedure` on `{sop}`. Record `valid` when zero errors remain, `revise` to fix structural findings in a new pass, or `invalid` when an unresolvable blocker stops the run.

### NN Step: Confirm Validated SOP
slug:: confirm-validated-sop
step_type:: task
executor:: agent
tool:: @nn-mcp
input:: @raci-accountability-matrix
output:: @validated-innfo-level-3-model

Record `@validated-innfo-level-3-model` at `{sop}` with its SHA-256 revision and close the run with outcome `completed`.

### NN Step: Stop for Invalid Model
slug:: stop-invalid-model
step_type:: task
tool:: @ai-agent
executor:: agent

Record the unresolved validation findings and finish with outcome `failed`. Leave the drafted document unvalidated.

# NN Artifact

## NN Artifact: Procedure Scope Definition
slug:: procedure-scope-definition
kind:: file
at:: runs/{run}/outputs/procedure-scope-definition/scope.md
verify:: human
Structured boundary contract defining the trigger, slots, scope, target roles, and terminal deliverables.

## NN Artifact: Decomposed Step Hierarchy
slug:: decomposed-step-hierarchy
kind:: file
at:: runs/{run}/outputs/decomposed-step-hierarchy/steps.md
verify:: human
Sequenced step graph with explicit executors, labelled decision branches, and bounded loops.

## NN Artifact: Toolchain & Dependency Map
slug:: toolchain-dependency-map
kind:: file
at:: runs/{run}/outputs/toolchain-dependency-map/dependencies.md
verify:: human
Mapping of external inputs, produced run artifacts, and bound tools per step.

## NN Artifact: RACI Accountability Matrix
slug:: raci-accountability-matrix
kind:: file
at:: runs/{run}/outputs/raci-accountability-matrix/raci.md
verify:: human
Cross-functional RACI governance assignment across procedure steps.

## NN Artifact: Validated iNNfo Level 3 Model
slug:: validated-innfo-level-3-model
kind:: file
at:: {sop}
verify:: file:{sop}
Validated, runnable Level 3 procedure model ready for execution in cogNNitive.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent drafting scope contracts, step bindings, matrices, and the Level 3 procedure document.

## NN Tools: Console
slug:: console
DomaiNN console displaying the procedure stepper, decisions, and run outputs for human review.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `validate_procedure`, `validate_knowledge`, and the procedure runner tools.

# NN Roles

## NN Roles: Business Process Architect
slug:: business-process-architect
scope:: internal
Defines process boundaries, slots, and operational objectives.

## NN Roles: Technical Workflow Modeler
slug:: technical-workflow-modeler
scope:: internal
Structures step graphs, artifact contracts, and Step Body Prose.

## NN Roles: Domain Operations Lead
slug:: domain-operations-lead
scope:: internal
Reviews scope boundaries and approves step sequencing.

## NN Roles: QA & Integrity Reviewer
slug:: qa-integrity-reviewer
scope:: internal
Runs `validate_procedure` and confirms model conformance before completion.

# NN matrices: step-roles matrix
| Step \ Roles | Business Process Architect | Technical Workflow Modeler | Domain Operations Lead | QA & Integrity Reviewer |
| :--- | :---: | :---: | :---: | :---: |
| Scope & Trigger Identification | Responsible | Consulted | Accountable | Informed |
| Scope Approval | Consulted | Informed | Accountable | Informed |
| Workflow Step Decomposition | Consulted | Responsible | Accountable | Informed |
| Artifact & Tool Attachment | Informed | Responsible | Accountable | Consulted |
| RACI Governance Assignment | Accountable | Responsible | Consulted | Informed |
| Integrity & Syntax Verification | Informed | Consulted | Informed | Responsible |
| Confirm Validated SOP | Informed | Consulted | Informed | Responsible |

# NN matrices: step-tools matrix
| Step \ Tools | AI Agent | Console | nn-mcp |
| :--- | :---: | :---: | :---: |
| Scope & Trigger Identification | Uses | - | - |
| Scope Approval | - | Uses | - |
| Workflow Step Decomposition | - | Uses | - |
| Artifact & Tool Attachment | Uses | - | - |
| RACI Governance Assignment | Uses | - | - |
| Integrity & Syntax Verification | - | - | Uses |
| Confirm Validated SOP | - | - | Uses |

# NN matrices: step-artifacts matrix
| Step \ Artifact | Procedure Scope Definition | Decomposed Step Hierarchy | Toolchain & Dependency Map | RACI Accountability Matrix | Validated iNNfo Level 3 Model |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Scope & Trigger Identification | Creates | - | - | - | - |
| Workflow Step Decomposition | Reviews | Creates | - | - | - |
| Artifact & Tool Attachment | - | Reviews | Creates | - | - |
| RACI Governance Assignment | - | - | Reviews | Creates | - |
| Integrity & Syntax Verification | - | - | - | Reviews | - |
| Confirm Validated SOP | - | - | - | Reviews | Creates |
