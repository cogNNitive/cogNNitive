---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Design a procedure"
slots:
  - name: intent
    kind: value
    required: true
    type: string
    label: What the procedure is for
    description: One or two sentences on the work the procedure covers and who does it.
  - name: name
    kind: value
    required: true
    type: string
    label: Name of the new procedure
    description: Enter a name, not a path. The document is saved in the procedures folder.
    output: { directory: procedures, suffix: _procedures_NN.md }
---

# NN Procedure

## NN Procedure: Design a procedure
slug:: design-a-procedure
short_name:: Design a procedure
category:: transformation
summary:: Turn a stated intent into a validated procedure document, using the runner features that fit: labelled branches, element artifacts with fills and calls.
tags:: [procedure, design, authoring]

Covers one new procedure from its intent to a validated document at `{name}` that the console can run. It does not cover improving a procedure that has runs; `improve-procedure-from-runs` covers that.

### NN Step: Look for an Existing Procedure
slug:: look-for-existing
step_type:: decision
decision:: Does a procedure already cover `{intent}`?
input:: {intent}
next:: [exists → @explain-existing, brief → @document-the-sop, new → @draft-the-procedure]
tool:: @nn-mcp
executor:: agent

Call `list_blueprint_procedures` and read the procedures of the domaiNN. Record `exists` when one covers `{intent}` and name it. Record `brief` when `{intent}` is an unstructured process description that needs an interview first. Record `new` otherwise.

### NN Step: Explain the Existing Procedure
slug:: explain-existing
step_type:: task
tool:: @nn-mcp
executor:: agent

Tell the person which procedure covers `{intent}` and how to start a run of it. Close the run without creating a document.

### NN Step: Document the SOP
slug:: document-the-sop
step_type:: task
call:: procedure-documentation-lifecycle
tool:: @nn-mcp
executor:: agent

Start a run of `procedure-documentation-lifecycle` with this step as caller. It turns the brief into a validated procedure document.

### NN Step: Draft the Procedure
slug:: draft-the-procedure
step_type:: task
output:: @procedure-document
next:: @validate-the-procedure
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Write the procedure document at `{name}`. Give each decision labelled branches. Build data that grows across steps as an element artifact with `fills::`. Split a one-time setup from recurring work with a `call::` between two procedures. Name every tool a step uses. Record the file as `@procedure-document`.

### NN Step: Validate the Procedure
slug:: validate-the-procedure
step_type:: decision
decision:: Does `validate_procedure` report neither errors nor warnings?
input:: @procedure-document
next:: [clean → @review-the-design, issues → @draft-the-procedure]
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Call `validate_procedure` on `{name}`. Record `clean` when it reports no error and no warning. Record `issues` otherwise and list each code with the step it names.

### NN Step: Review the Design
slug:: review-the-design
step_type:: decision
decision:: Does the procedure describe the work as people do it?
input:: @procedure-document
next:: [approve → @hand-over, revise → @draft-the-procedure]
tool:: @console
executor:: human

Open the procedure in the console and read its steps in order. Record `approve` when it matches the work, or `revise` and name what differs.

### NN Step: Hand Over
slug:: hand-over
step_type:: task
tool:: @nn-mcp
executor:: agent

Call `regenerate_console` so the procedure appears in the console. Tell the person how to start a run of it from the Procedures tab. Close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person reviews the procedure.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `list_blueprint_procedures`, `validate_procedure` and `regenerate_console`.

# NN Artifact

## NN Artifact: Procedure Document
slug:: procedure-document
kind:: file
at:: {name}
The new procedure document.
