---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Approve Purchase
slug:: admin-purchase-approval
short_name:: Approve Purchase
category:: custom
summary:: Agent checks ceiling and administrator decides.

### NN Step: Check purchase ceiling
slug:: check-purchase-ceiling
step_type:: task
executor:: agent
next:: @record-purchase-decision
Confirm amount is at most EUR 1,500; no order placed yet.

### NN Step: Record purchase decision
slug:: record-purchase-decision
step_type:: task
executor:: human
Approve simulated order, reject, or request correction.
