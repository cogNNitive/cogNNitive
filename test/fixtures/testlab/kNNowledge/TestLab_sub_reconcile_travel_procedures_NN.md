---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Reconcile Travel
slug:: admin-travel-reconcile
short_name:: Reconcile Travel
category:: custom
summary:: Agent calculates eligible amount and administrator confirms totals.

### NN Step: Calculate eligible amount
slug:: calculate-travel-eligible
step_type:: task
executor:: agent
next:: @confirm-travel-totals
Calculate EUR 120.40 eligible and EUR 142.00 pending.

### NN Step: Confirm travel totals
slug:: confirm-travel-totals
step_type:: task
executor:: human
Confirm or correct the totals and return to caller.

