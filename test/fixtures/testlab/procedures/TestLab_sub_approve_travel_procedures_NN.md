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
step_type:: decision
decision:: Is the eligible EUR 120.40 approved, rejected, or returned for correction?
executor:: human
next:: [approve → @close-travel-decision, reject → @close-travel-decision, return → @close-travel-decision]
Choose approve, reject, or return for correction.

### NN Step: Close travel decision
slug:: close-travel-decision
step_type:: task
executor:: agent
Note the chosen outcome for the caller; no reimbursement is made.

