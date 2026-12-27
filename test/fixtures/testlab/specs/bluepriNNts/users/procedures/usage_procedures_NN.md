---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Users Blueprint"
---

# NN Procedure

## NN Procedure: Using the Users Blueprint
slug:: using-the-users-blueprint
short_name:: Declare who curates a domaiNN
category:: transformation
summary:: Make sure the domaiNN holds a users model, then register a curator in it.
tags:: [procedure, users, routing]

Covers the first use of the `users` bluepriNNt in a domaiNN: the document that holds the people, then one person. It does not cover removing a person. A run starts when a person wants the console to know who curates the domaiNN.

### NN Step: Check the Users Model
slug:: check-the-users-model
step_type:: decision
decision:: Does the domaiNN already hold a users model?
next:: [present → @run-register, missing → @add-the-users-model]
tool:: @nn-mcp
executor:: agent

List the models of the domaiNN with `list_knowledge`. Record `present` when a model follows the `users` bluepriNNt. Record `missing` otherwise.

### NN Step: Add the Users Model
slug:: add-the-users-model
step_type:: task
call:: domaiNN/create-knowledge-model
next:: @run-register
tool:: @nn-mcp
executor:: agent

Start a run of `create-knowledge-model` from the `domaiNN` package for the `users` bluepriNNt with the model name `users` and this step as caller.

### NN Step: Run the Registration
slug:: run-register
step_type:: task
call:: register-curators
tool:: @nn-mcp
executor:: agent

Start a run of `register-curators` with this step as caller. The run asks for one person.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `list_knowledge`, `procedure_start` and `procedure_record`.
