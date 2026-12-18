---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Approve Invoice
slug:: admin-invoice-approval
short_name:: Approve Invoice
category:: custom
summary:: Agent checks payment details and administrator records readiness.

### NN Step: Check payment details
slug:: check-payment-details
step_type:: task
executor:: agent
next:: @record-payment-decision
Verify reconciled amount, due date, and bank suffix; no transfer.

### NN Step: Record payment decision
slug:: record-payment-decision
step_type:: task
executor:: human
Record ready, reject, or return for correction.

