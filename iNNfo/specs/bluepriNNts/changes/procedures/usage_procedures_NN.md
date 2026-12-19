---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Changes Blueprint"
---

# NN Procedure

## NN Procedure: Using the Changes Blueprint
slug:: using-the-changes-blueprint
short_name:: Review pending changesets
category:: audit
summary:: Find the changesets that wait for a decision and send the first one to review.
tags:: [procedure, changes, routing]

Covers finding a changeset that is proposed but not applied and handing it to `review-and-apply-changeset`. It does not cover writing a changeset. A run starts when a person wants to know what waits for a decision.

### NN Step: Find Pending Changesets
slug:: find-pending-changesets
step_type:: decision
decision:: Does a changeset wait for a decision?
next:: [pending → @run-the-review, none → @report-nothing-pending]
tool:: @nn-mcp
executor:: agent

List the changesets under `changes/`. Record `pending` when one has the status `proposed` and name the oldest. Record `none` when every changeset is applied, rejected or withdrawn.

### NN Step: Run the Review
slug:: run-the-review
step_type:: task
call:: review-and-apply-changeset
tool:: @nn-mcp
executor:: agent

Start a run of `review-and-apply-changeset` for the oldest pending changeset with this step as caller.

### NN Step: Report Nothing Pending
slug:: report-nothing-pending
step_type:: task
tool:: @nn-mcp
executor:: agent

Tell the person that no changeset waits for a decision. Close the run.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_start` and `procedure_record`.
