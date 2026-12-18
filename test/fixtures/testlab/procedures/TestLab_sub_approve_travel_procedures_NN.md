---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Approve Travel
slug:: admin-travel-approval
short_name:: Approve Travel
category:: custom
summary:: Agent checks pending lines and administrator decides.

### NN Step: Check pending lines
slug:: check-pending-lines
step_type:: task
executor:: agent
next:: @record-travel-decision
Ensure hotel remains excluded until evidence arrives.

### NN Step: Record travel decision
slug:: record-travel-decision
step_type:: task
executor:: human
Approve eligible EUR 120.40, reject, or return for correction.

