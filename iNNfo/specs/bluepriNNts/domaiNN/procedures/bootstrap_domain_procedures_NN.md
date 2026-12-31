---
level: 3
parent_spec:
  name: "procedures_V_0-15-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Bootstrap a domaiNN"
slots:
  - name: purpose
    kind: value
    required: true
    type: string
    label: Purpose of the domaiNN
    description: One or two sentences on what the domaiNN is for and who uses it.
---

# NN Procedure

## NN Procedure: Bootstrap a domaiNN
slug:: bootstrap-domain
short_name:: Bootstrap a domaiNN
category:: transformation
summary:: The one-time birth of a domaiNN: structure, curators, sources, kNNowledge models, own procedures, console views and a first audit, each a procedure of its own called in order.
tags:: [procedure, domain, bootstrap, orchestration]

Covers taking an empty domaiNN to one that has a structure, people, sources, models and a first clean audit. It does not cover recurring care of a domaiNN, which `improve-domain` covers. A run starts once, when a new domaiNN has a stated purpose.

### NN Step: Design the Structure
slug:: design-structure
step_type:: task
call:: design-domain-structure
input:: {purpose}
next:: @decide-curators
tool:: @nn-mcp
executor:: agent

Start a run of `design-domain-structure` with `{purpose}` and this step as caller. Continue when that run completes.

### NN Step: Decide on Curators
slug:: decide-curators
step_type:: decision
decision:: Does another person curate or review this domaiNN?
next:: [register → @register-curator, done → @decide-sources]
max_attempts:: 6
tool:: @console
executor:: human

Record `register` to declare one more person, or `done` when everyone who curates the domaiNN is declared. Each pass declares one person.

### NN Step: Register a Curator
slug:: register-curator
step_type:: task
call:: users/register-curators
next:: @decide-curators
tool:: @nn-mcp
executor:: agent

Start a run of `register-curators` from the `users` package with this step as caller. The run asks for one person.

### NN Step: Decide on Sources
slug:: decide-sources
step_type:: decision
decision:: Which source material does the domaiNN start from?
next:: [documents → @ingest-documents, media-tabular → @import-media, done → @check-model-plan]
max_attempts:: 6
tool:: @console
executor:: human

Record `documents` for PDF, DOCX, Markdown, plain text or a synchronized origin. Record `media-tabular` for audio, video, images or spreadsheets. Record `done` when no source material is left to bring in.

### NN Step: Ingest Documents
slug:: ingest-documents
step_type:: task
call:: sources/ingest-document-sources
next:: @decide-sources
tool:: @nn-mcp
executor:: agent

Start a run of `ingest-document-sources` from the `sources` package with this step as caller.

### NN Step: Import Media and Tabular Files
slug:: import-media
step_type:: task
call:: sources/import-media-and-tabular-sources
next:: @decide-sources
tool:: @nn-mcp
executor:: agent

Start a run of `import-media-and-tabular-sources` from the `sources` package with this step as caller.

### NN Step: Check the Model Plan
slug:: check-model-plan
step_type:: decision
decision:: Does the approved structure plan hold a model to create?
next:: [create → @create-model, none → @decide-procedures]
tool:: @nn-mcp
executor:: agent

Read the structure plan the person approved in the `design-domain-structure` run. Record `create` when it lists at least one model, or `none` when it lists no model. Create no model the plan does not hold.

### NN Step: Create a Model
slug:: create-model
step_type:: task
call:: create-knowledge-model
next:: @decide-more-models
max_attempts:: 6
tool:: @nn-mcp
executor:: agent

Start a run of `create-knowledge-model` for the next model in the structure plan, with this step as caller.

### NN Step: Decide on More Models
slug:: decide-more-models
step_type:: decision
decision:: Does the structure plan hold another model to create?
next:: [another → @create-model, enough → @decide-procedures]
tool:: @console
executor:: human

Compare the models created so far with the structure plan. Record `another` while a planned model is missing, or `enough` when the plan is complete.

### NN Step: Decide on Own Procedures
slug:: decide-procedures
step_type:: decision
decision:: Does the domaiNN need procedures of its own?
next:: [design → @design-procedure, skip → @decide-views]
tool:: @console
executor:: human

Record `design` when the people of this domaiNN repeat a sequence of work that no shipped procedure covers. Record `skip` otherwise.

### NN Step: Design a Procedure
slug:: design-procedure
step_type:: task
call:: procedures/design-a-procedure
next:: @decide-views
tool:: @nn-mcp
executor:: agent

Start a run of `design-a-procedure` from the `procedures` package with this step as caller.

### NN Step: Decide on Console Views
slug:: decide-views
step_type:: decision
decision:: Does the domaiNN need a custom console view or sheet?
next:: [design → @design-views, skip → @first-audit]
tool:: @console
executor:: human

Record `design` when a recurring task of the domaiNN needs its own tab or its own presentation of one unit. Record `skip` when the generic console serves.

### NN Step: Design Console Views
slug:: design-views
step_type:: task
call:: design-console-views
next:: @first-audit
tool:: @nn-mcp
executor:: agent

Start a run of `design-console-views` with this step as caller.

### NN Step: Run the First Audit
slug:: first-audit
step_type:: task
call:: improve-domain
next:: @record-summary
tool:: @nn-mcp
executor:: agent

Start a run of `improve-domain` with this step as caller. A clean first audit closes the bootstrap.

### NN Step: Record the Summary
slug:: record-summary
step_type:: task
output:: @bootstrap-summary
tool:: @nn-mcp
executor:: agent

Write the summary of the bootstrap: the called runs and their outcomes, the models created and anything left open. Record the file as `@bootstrap-summary` and close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person decides each branch and follows every called run.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_start`, `procedure_record` and `procedure_state`.

# NN Artifact

## NN Artifact: Bootstrap Summary
slug:: bootstrap-summary
kind:: file
at:: runs/{run}/outputs/bootstrap-summary/summary.md
The called runs of the bootstrap, the models created and the findings left open.
