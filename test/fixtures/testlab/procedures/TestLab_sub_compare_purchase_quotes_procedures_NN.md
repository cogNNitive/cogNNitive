---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Compare Purchase Quotes
slug:: admin-purchase-compare
short_name:: Compare Purchase Quotes
category:: custom
summary:: Agent compares prices and administrator confirms deadline.

### NN Step: Compare offers
slug:: compare-offers
step_type:: task
executor:: agent
next:: @confirm-deadline
Compare price, ceiling, and delivery; recommend without commitment.

### NN Step: Confirm deadline
slug:: confirm-deadline
step_type:: task
executor:: human
Confirm required date and return recommendation to caller.

