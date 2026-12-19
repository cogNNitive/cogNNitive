---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Scenario"
---

# NN Procedure

## NN Procedure: Prepare Travel Expense
slug:: admin-prepare-travel
short_name:: Prepare Travel
category:: custom
summary:: Reconcile a fictional travel claim with nested evidence and approval handovers.

Case **TRV-2026-118**: Elena Ruiz, Berlin?Hamburg, rail EUR 86.40, hotel EUR 142.00 (folio missing), meals EUR 34.00 (daily cap EUR 40). Claimant account ends 7310. All fictional.

### NN Step: Check travel policy
slug:: travel-policy
step_type:: task
executor:: agent
call:: admin-travel-policy
next:: @travel-evidence
Check policy and flag missing folio; do not infer evidence.

### NN Step: Resolve missing evidence
slug:: travel-evidence
step_type:: task
executor:: human
call:: admin-travel-evidence
next:: @travel-reconcile
State whether the folio can be supplied. Default simulation: unavailable; mark hotel pending.

### NN Step: Reconcile claim
slug:: travel-reconcile
step_type:: task
executor:: agent
call:: admin-travel-reconcile
next:: @travel-approve
Return eligible EUR 120.40 and pending EUR 142.00 separately.

### NN Step: Manager decision
slug:: travel-approve
step_type:: decision
decision:: Is the eligible amount approved, rejected, or returned for correction?
executor:: human
call:: admin-travel-approval
next:: [approve → @travel-close, reject → @travel-close, return → @travel-close]
Choose approve, reject, or return for correction; never reimburse pending hotel cost.

### NN Step: Close travel claim
slug:: travel-close
step_type:: task
executor:: agent
Note the chosen outcome; no reimbursement is made.

