---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Using the Procedures Blueprint"
slots:
  - name: procedure
    kind: value
    required: false
    default: ""
    type: string
    label: Target procedure
    description: Optional procedure slug or id to start after inspecting the catalog.
---

# NN Procedure

## NN Procedure: Using the Procedures Blueprint
slug:: using-the-procedures-blueprint
short_name:: Run a procedure
category:: transformation
summary:: Discover available procedures across domain and bluepriNNt scopes, optionally author a new SOP, start a run, record steps and human requests, and close the run.
tags:: [procedure, runs, workflow, execution, guidance]

Covers selecting and running one procedure under the `procedures` and `runs` bluepriNNts, from catalog discovery to a closed run record under `runs/`. It does not cover the domain-specific work inside each called procedure. A run starts when a person or agent wants to execute a repeatable workflow with auditable state.

### NN Step: Discover Available Procedures
slug:: discover-available-procedures
step_type:: task
next:: @select-or-author-procedure
input:: domaiNN_NN.md
output:: @procedure-selection
tool:: @nn-mcp
executor:: agent

Call `list_blueprint_procedures` to inspect every selected procedure across model, domain, and bluepriNNt scopes. Confirm the target `{procedure}` (if given) and its required slots, then record the selection in the run outputs.

### NN Step: Select or Author a Procedure
slug:: select-or-author-procedure
step_type:: decision
decision:: Is the needed workflow already in the catalog, or should a new SOP be authored first?
next:: [run-existing → @execute-and-close-run, author-new → @author-new-procedure]
input:: @procedure-selection
tool:: @console
executor:: human

Review the discovered procedures and their summaries. Record `run-existing` to run a cataloged procedure, or `author-new` to document a new SOP first. This decision is performed by the procedure operator.

### NN Step: Author a New Procedure
slug:: author-new-procedure
step_type:: task
next:: @execute-and-close-run
call:: procedure-documentation-lifecycle
input:: @procedure-selection
output:: @authored-procedure-note
tool:: @nn-mcp
executor:: agent

Start a run of `procedure-documentation-lifecycle` to draft and validate the new SOP under `procedures/`. Record the new procedure slug and file path in the run outputs.

### NN Step: Execute and Close the Run
slug:: execute-and-close-run
step_type:: task
input:: @procedure-selection
output:: @completed-run-summary
tool:: @nn-mcp
executor:: agent

Start the target procedure with `procedure_start`, supplying every required slot. Advance steps with `procedure_record`, consume pending human `Step Request` rows from `procedure_pending`, verify required outputs, and close the run once terminal.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `list_blueprint_procedures`, `procedure_start`, `procedure_state`, `procedure_record`, `procedure_pending`, and `validate_procedure`.

## NN Tools: Console
slug:: console
The domaiNN console where a person inspects procedure graphs, answers decisions, fills element fields, and submits step requests.

# NN Artifact

## NN Artifact: Procedure Selection
slug:: procedure-selection
kind:: file
at:: runs/{run}/outputs/procedure-selection/selection.md
The chosen procedure id, its scope origin, and the slot values required to start it.

## NN Artifact: Authored Procedure Note
slug:: authored-procedure-note
kind:: file
required:: false
at:: runs/{run}/outputs/authored-procedure-note/note.md
Path and slug of the newly validated SOP authored before execution.

## NN Artifact: Completed Run Summary
slug:: completed-run-summary
kind:: file
at:: runs/{run}/outputs/completed-run-summary/summary.md
Run id, terminal status, and produced artifact references of the executed procedure run.
