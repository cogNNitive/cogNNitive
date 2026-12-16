---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Using the domaiNN Core Blueprint"
slots:
  - name: blueprint
    kind: value
    required: false
    default: ""
    type: string
    label: Additional bluepriNNt
    description: Optional bluepriNNt name to hydrate before authoring the first kNNowledge model.
---

# NN Procedure

## NN Procedure: Using the domaiNN Core Blueprint
slug:: using-the-domain-core-blueprint
short_name:: Set up a domaiNN
category:: transformation
summary:: Check a domaiNN root, optionally hydrate a domain bluepriNNt, author the first validated kNNowledge model, and open the console.
tags:: [procedure, domain, getting-started, setup, onboarding]

Covers onboarding a domaiNN from its root manifest to a validated first kNNowledge model and working console. It does not cover installing cogNNitive globally or packaging an owned bluepriNNt. A run starts when a new or unverified domaiNN is ready for initial setup.

### NN Step: Check the Domain Root
slug:: check-the-domain-root
step_type:: task
next:: @choose-domain-blueprints
input:: domaiNN_NN.md
output:: @domain-check-report
tool:: @nn-mcp
executor:: agent

Run `check_domain` on the domaiNN root. Confirm `domaiNN_NN.md`, the standard folders, and every Core bluepriNNt lock entry resolve cleanly. Record the check summary in the run outputs.

### NN Step: Choose Domain BluepriNNts
slug:: choose-domain-blueprints
step_type:: decision
decision:: Does this domaiNN need an additional bluepriNNt hydrated before authoring its first model?
next:: [hydrate → @hydrate-domain-blueprint, core-only → @author-first-model]
input:: @domain-check-report
tool:: @console
executor:: human

Review the Core bluepriNNts already installed in `specs/bluepriNNts/`. Record `hydrate` when the domaiNN needs another bluepriNNt from the global store, or `core-only` when the installed Core bluepriNNts suffice. This decision is performed by the domaiNN owner.

### NN Step: Hydrate Domain BluepriNNt
slug:: hydrate-domain-blueprint
step_type:: task
next:: @author-first-model
input:: @domain-check-report
output:: @hydrated-blueprint-record
tool:: @nn-mcp
executor:: agent

Call `hydrate_blueprint` for `{blueprint}` (or the bluepriNNt chosen in the previous decision) so its spec and lock entry live locally under `specs/bluepriNNts/`. Record the hydrated bluepriNNt name and version in the run outputs.

### NN Step: Author the First Model
slug:: author-first-model
step_type:: task
next:: @verify-and-open-console
call:: create-knowledge-model
input:: @domain-check-report
output:: @initial-model-record
tool:: @nn-mcp
executor:: agent

Start a run of `create-knowledge-model` to author and validate the domaiNN's first Level 3 kNNowledge model through a changeset. Record the resulting model path and run id in the run outputs.

### NN Step: Verify and Open the Console
slug:: verify-and-open-console
step_type:: task
input:: @initial-model-record
output:: @ready-domain-report
tool:: @console
executor:: human

Run `check_domain` and `regenerate_console`, then open `domaiNN_console.html` to confirm the new model and Navigator render cleanly. Record the verification note and close the run.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `check_domain`, `hydrate_blueprint`, `regenerate_console`, and the procedure runner tools.

## NN Tools: Console
slug:: console
The domaiNN console (`domaiNN_console.html`) where a person inspects models, answers decisions, and reviews runs.

# NN Artifact

## NN Artifact: Domain Check Report
slug:: domain-check-report
kind:: file
at:: runs/{run}/outputs/domain-check-report/report.md
Summary of `check_domain` findings confirming the domaiNN root and Core bluepriNNts are healthy.

## NN Artifact: Hydrated BluepriNNt Record
slug:: hydrated-blueprint-record
kind:: file
required:: false
at:: runs/{run}/outputs/hydrated-blueprint-record/record.md
Name and version of the additional bluepriNNt hydrated into `specs/bluepriNNts/`.

## NN Artifact: Initial Model Record
slug:: initial-model-record
kind:: file
at:: runs/{run}/outputs/initial-model-record/record.md
Path and run reference of the first validated kNNowledge model created for this domaiNN.

## NN Artifact: Ready Domain Report
slug:: ready-domain-report
kind:: file
at:: runs/{run}/outputs/ready-domain-report/report.md
Final setup confirmation recording `check_domain` status and console verification.
