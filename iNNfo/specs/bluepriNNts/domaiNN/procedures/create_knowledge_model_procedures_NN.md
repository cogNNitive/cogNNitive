---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-1"
title: "Create a kNNowledge Model Procedure"
slots:
  - name: blueprint
    kind: value
    required: true
    type: string
    label: Target bluepriNNt
    description: Installed Level 2 bluepriNNt name under specs/bluepriNNts/ that governs the new model.
  - name: model
    kind: value
    required: true
    type: string
    label: Name of the new model
    description: Enter a short name, not a path. The model will be saved under kNNowledge/.
    output: { directory: kNNowledge, suffix: _NN.md }
---

# NN Procedure

## NN Procedure: Create a kNNowledge Model
slug:: create-knowledge-model
short_name:: Create a knowledge model
category:: transformation
summary:: Inspect a bluepriNNt schema, propose and review an add_model changeset, apply and validate the new Level 3 kNNowledge model, and confirm its domain registration.
tags:: [procedure, knowledge, model, changeset, validation]

Covers creating one Level 3 kNNowledge document conforming to `{blueprint}` from schema inspection to a validated model indexed in `domaiNN_NN.md`. It does not cover authoring a new Level 2 bluepriNNt or importing raw sources. A run starts when a domaiNN needs a new structured kNNowledge model.

### NN Step: Inspect BluepriNNt Schema
slug:: inspect-blueprint-schema
step_type:: task
next:: @propose-model-changeset
input:: {blueprint}
output:: @schema-brief
tool:: @nn-mcp
executor:: agent

Read `{blueprint}` through `get_blueprint` to capture its concepts, required fields, storage mode, and placement rules. Record the schema brief in the run outputs so the changeset matches the contract.

### NN Step: Propose Model Changeset
slug:: propose-model-changeset
step_type:: task
next:: @review-model-changeset
input:: @schema-brief
output:: @model-proposal
tool:: @nn-mcp
executor:: agent
max_attempts:: 3

Call `propose_changeset` with `add_model` for `{model}` and its initial elements, citing every factual claim in `sources::` when backed by imported sources. Record the proposed changeset file at its actual path as `@model-proposal`.

### NN Step: Review Model Changeset
slug:: review-model-changeset
step_type:: decision
decision:: Approve the proposed model changeset for application, or return to drafting for revisions?
next:: [approve → @apply-and-validate-model, revise → @propose-model-changeset]
input:: @model-proposal
tool:: @console
executor:: human

Inspect the proposed model structure, field values, and source citations in the console. Record `approve` when the model is ready to apply, or `revise` with notes to adjust the changeset.

### NN Step: Apply and Validate Model
slug:: apply-and-validate-model
step_type:: decision
decision:: Did validate_knowledge pass with zero errors after applying the changeset?
next:: [valid → @confirm-validated-model, invalid → @propose-model-changeset]
input:: @model-proposal
output:: @model-changeset
tool:: @nn-mcp
executor:: agent

Apply the approved changeset with `apply_change`, then run `validate_knowledge` on the created model. Record the applied changeset as `@model-changeset` and record `valid` when validation reports zero errors, or `invalid` to propose a corrective changeset.

### NN Step: Confirm Validated Model
slug:: confirm-validated-model
step_type:: task
input:: @model-changeset
output:: @validated-model
tool:: @nn-mcp
executor:: agent

Run `check_domain` to verify `domaiNN_NN.md` indexes the model cleanly. Record the validated model using its actual domain-relative file path and close the run.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `get_blueprint`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `check_domain`.

## NN Tools: Console
slug:: console
The domaiNN console where a person reviews proposed changesets and approves decisions.

# NN Artifact

## NN Artifact: Schema Brief
slug:: schema-brief
kind:: file
at:: runs/{run}/outputs/schema-brief/brief.md
Summary of concepts, required fields, and placement rules extracted from `{blueprint}`.

## NN Artifact: Model Proposal
slug:: model-proposal
kind:: file
The proposed changeset file for review, before it is applied.

## NN Artifact: Model Changeset
slug:: model-changeset
kind:: changeset
The applied changeset creating `{model}` and its initial elements.

## NN Artifact: Validated Model
slug:: validated-model
kind:: file
Validated Level 3 kNNowledge document conforming to `{blueprint}` and indexed by the domaiNN.
