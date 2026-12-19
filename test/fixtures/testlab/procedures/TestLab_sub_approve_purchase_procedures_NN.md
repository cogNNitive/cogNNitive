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
step_type:: decision
decision:: Is the simulated order approved, rejected, or sent back for correction?
executor:: human
next:: [approve → @close-purchase-decision, reject → @close-purchase-decision, correction → @close-purchase-decision]
Choose approve, reject, or correction for the simulated order.

### NN Step: Close purchase decision
slug:: close-purchase-decision
step_type:: task
executor:: agent
Note the chosen outcome for the caller; no order is placed.
