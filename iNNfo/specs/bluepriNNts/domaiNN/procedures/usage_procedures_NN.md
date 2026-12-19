---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Using the domaiNN Core Blueprint"
---

# NN Procedure

## NN Procedure: Using the domaiNN Core Blueprint
slug:: using-the-domain-core-blueprint
short_name:: Set up or improve a domaiNN
category:: transformation
summary:: Entry point of the domaiNN blueprint: route a new domaiNN to its one-time bootstrap and an existing one to its recurring improvement pass.
tags:: [procedure, domain, getting-started, routing]

Covers choosing between setting up a new domaiNN and improving one that already holds knowledge. It does not cover the work itself: the bootstrap and the improvement pass are procedures of their own. A run starts when a person opens a domaiNN and does not know where to begin.

### NN Step: Choose the Path
slug:: choose-the-path
step_type:: decision
decision:: Is this a new domaiNN to set up, or an existing domaiNN to improve?
next:: [new → @run-bootstrap, existing → @run-improvement]
tool:: @console
executor:: human

Record `new` for a domaiNN that holds no kNNowledge model yet. Record `existing` for a domaiNN that already holds models, sources or procedures.

### NN Step: Run the Bootstrap
slug:: run-bootstrap
step_type:: task
call:: bootstrap-domain
tool:: @nn-mcp
executor:: agent

Ask the person for the purpose of the domaiNN, then start a run of `bootstrap-domain` with that purpose and this step as caller.

### NN Step: Run the Improvement Pass
slug:: run-improvement
step_type:: task
call:: improve-domain
tool:: @nn-mcp
executor:: agent

Start a run of `improve-domain` with this step as caller.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person chooses the path and follows the called run.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_start` and `procedure_record`.
