---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Check Travel Policy
slug:: admin-travel-policy
short_name:: Check Travel Policy
category:: custom
summary:: Agent checks limits and administrator confirms purpose.

### NN Step: Check travel limits
slug:: check-travel-limits
step_type:: task
executor:: agent
next:: @confirm-trip-purpose
Check trip duration, meal cap, total, and missing folio.

### NN Step: Confirm trip purpose
slug:: confirm-trip-purpose
step_type:: task
executor:: human
Confirm client workshop and return context to caller.

