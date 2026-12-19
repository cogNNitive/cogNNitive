---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Design the structure of a domaiNN"
slots:
  - name: purpose
    kind: value
    required: true
    type: string
    label: Purpose of the domaiNN
    description: One or two sentences on what the domaiNN is for and who uses it.
---

# NN Procedure

## NN Procedure: Design the structure of a domaiNN
slug:: design-domain-structure
short_name:: Design a domaiNN structure
category:: transformation
summary:: Check the domaiNN root, choose the bluepriNNts that fit its purpose, hydrate them and agree the list of kNNowledge models to create.
tags:: [procedure, domain, structure, blueprints]

Covers the first decisions of a new domaiNN: which bluepriNNts it carries and which models it will hold. It does not create the models; `create-knowledge-model` does, one run per model.

### NN Step: Check the domaiNN Root
slug:: check-the-domain-root
step_type:: task
output:: @domain-check-report
next:: @survey-blueprints
tool:: @nn-mcp
executor:: agent

Run `check_domain` on the domaiNN root. Report whether `domaiNN_NN.md` exists, which bluepriNNts it already carries and which diagnostics the check raises. Record the report as `@domain-check-report`.

### NN Step: Survey the BluepriNNts
slug:: survey-blueprints
step_type:: task
input:: @domain-check-report
output:: @blueprint-options
next:: @choose-blueprints
tool:: @nn-mcp
executor:: agent

Call `list_blueprints` and `get_blueprint` for each candidate. Compare every bluepriNNt with `{purpose}`. List the bluepriNNts worth hydrating, each with one sentence on why it fits. Record the list as `@blueprint-options`.

### NN Step: Choose the BluepriNNts
slug:: choose-blueprints
step_type:: decision
decision:: Does the domaiNN need bluepriNNts beyond the ones it already carries?
next:: [hydrate → @hydrate-blueprints, core-only → @plan-structure]
tool:: @console
executor:: human

Read `@blueprint-options`. Record `hydrate` to add the bluepriNNts you accept, or `core-only` to keep the bluepriNNts the domaiNN already carries.

### NN Step: Hydrate the BluepriNNts
slug:: hydrate-blueprints
step_type:: task
output:: @hydration-record
next:: @plan-structure
tool:: @nn-mcp
executor:: agent

Call `hydrate_blueprint` for each accepted bluepriNNt. Record each name and the version that landed in `@hydration-record`.

### NN Step: Plan the Structure
slug:: plan-structure
step_type:: task
input:: @blueprint-options
output:: @structure-plan
next:: @review-structure
max_attempts:: 3
tool:: @nn-mcp
executor:: agent

List the kNNowledge models the domaiNN needs. Give each model a file name, the bluepriNNt it follows and one sentence on what it holds. Order the list by dependency. Record the plan as `@structure-plan`.

### NN Step: Review the Structure
slug:: review-structure
step_type:: decision
decision:: Does the structure plan fit the purpose of the domaiNN?
next:: [approve → @confirm-structure, revise → @plan-structure]
tool:: @console
executor:: human

Read `@structure-plan`. Record `approve` when the models cover the purpose, or `revise` and name what is missing or surplus.

### NN Step: Confirm the Structure
slug:: confirm-structure
step_type:: task
input:: @structure-plan
tool:: @nn-mcp
executor:: agent

Run `check_domain` once more and confirm that it raises no new error. Tell the person which models the plan holds and that `create-knowledge-model` creates each one. Close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person chooses and reviews.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `check_domain`, `list_blueprints`, `get_blueprint` and `hydrate_blueprint`.

# NN Artifact

## NN Artifact: Domain Check Report
slug:: domain-check-report
kind:: file
at:: runs/{run}/outputs/domain-check-report/report.md
The state of the domaiNN root and the diagnostics of `check_domain`.

## NN Artifact: BluepriNNt Options
slug:: blueprint-options
kind:: file
at:: runs/{run}/outputs/blueprint-options/options.md
The bluepriNNts that fit the purpose, each with the reason it fits.

## NN Artifact: Hydration Record
slug:: hydration-record
kind:: file
at:: runs/{run}/outputs/hydration-record/record.md
The bluepriNNts hydrated in this run and the version of each.

## NN Artifact: Structure Plan
slug:: structure-plan
kind:: file
at:: runs/{run}/outputs/structure-plan/plan.md
The models to create, each with its file name, bluepriNNt and purpose.
