---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Reconcile Invoice
slug:: admin-invoice-reconcile
short_name:: Reconcile Invoice
category:: custom
summary:: Agent checks invoice adjustment and administrator confirms it.

### NN Step: Check adjustment
slug:: check-invoice-adjustment
step_type:: task
executor:: agent
next:: @confirm-adjustment
Verify EUR 96.05 credit, or mark corrected invoice pending.

### NN Step: Confirm adjustment
slug:: confirm-adjustment
step_type:: decision
decision:: Is the adjustment arithmetic correct?
executor:: human
next:: [confirm → @close-adjustment, correction → @close-adjustment]
Choose confirm, or correction to request a corrected invoice.

### NN Step: Close adjustment
slug:: close-adjustment
step_type:: task
executor:: agent
Note the chosen outcome for the caller.

