---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the domaiNN Core Blueprint"
---

# NN Procedure

## NN Procedure: Using the domaiNN Core Blueprint
slug:: using-the-domain-core-blueprint
short_name:: Use the domaiNN core
category:: transformation
summary:: What the domaiNN core bluepriNNt gives every domaiNN: a root document that indexes its models, and the procedure that turns an owned bluepriNNt into a portable package.
inputs_required:: @domain-root
outputs_expected:: @packaging-run
tags:: [procedure, domain, packaging]

Covers one domaiNN from its root document to a packaging run of one of its owned bluepriNNts. It does not cover the content of the models the domaiNN holds. It starts when a domaiNN has an owned bluepriNNt ready to leave it as a package.

### NN Work: Check the Domain Root
slug:: check-the-domain-root
step_type:: task
next:: @start-the-packaging-procedure
input:: @domain-root
output:: @domain-root
tool:: @nn-mcp
executor:: agent
scope:: internal
Run `check_domain` on the domaiNN. Its root document `domaiNN_NN.md` indexes the models, and every model resolves the bluepriNNt it follows; fix what the check names before packaging anything from it.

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
