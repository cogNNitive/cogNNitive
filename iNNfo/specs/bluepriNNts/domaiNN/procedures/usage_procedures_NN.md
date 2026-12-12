---
level: 3
parent_spec:
  name: "procedures_V_0-10-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the domaiNN Core Blueprint"
---

# NN Procedure

## NN Procedure: Using the domaiNN Core Blueprint
slug:: using-the-domain-core-blueprint
short_name:: Package an owned bluepriNNt
category:: transformation
summary:: Check the domaiNN root, then package one bluepriNNt that this domaiNN owns. Use this procedure when the goal is to create a portable bluepriNNt package, not to set up a domaiNN.
inputs_required:: @domain-root
outputs_expected:: @packaging-run
tags:: [procedure, domain, packaging]

Covers checking a domaiNN root and packaging one bluepriNNt owned by that domaiNN. It does not cover the content of the knowledge documents the domaiNN holds. Start when an owned bluepriNNt is ready to become a portable package.

### NN Work: Check the Domain Root
slug:: check-the-domain-root
step_type:: task
next:: @start-the-packaging-procedure
input:: @domain-root
output:: @domain-root
tool:: @nn-mcp
executor:: agent
scope:: internal
Run `check_domain` on the domaiNN. Its root document `domaiNN_NN.md` indexes the knowledge documents, and each document resolves the bluepriNNt it follows. Fix the issues reported by the check before packaging.

### NN Work: Start the Packaging Procedure
slug:: start-the-packaging-procedure
step_type:: task
input:: @domain-root
output:: @packaging-run
tool:: @nn-mcp
executor:: agent
scope:: internal
Start `procedure_start` with `procedure: package-domain-as-blueprint` and `params: { name: <owned bluepriNNt> }`, then follow its steps. An owned bluepriNNt lives under `specs/bluepriNNts/<name>/` with no `.blueprint-lock.json` entry.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
scope:: internal
The iNNfo MCP server: `check_domain`, `procedure_start` and `procedure_record`.

# NN Artifact

## NN Artifact: Domain Root
slug:: domain-root
kind:: file
at:: domaiNN_NN.md
summary:: The `domaiNN_NN.md` document at the root of the domaiNN.

## NN Artifact: Packaging Run
slug:: packaging-run
kind:: file
required:: false
summary:: The run of `package-domain-as-blueprint` recorded under `executions/`.
