---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Scenario"
---

# NN Procedure

## NN Procedure: Process Supplier Invoice
slug:: admin-process-invoice
short_name:: Process Invoice
category:: custom
summary:: Process a fictional invoice through nested agent and administrator handovers.

Case **INV-2026-0417**: Northwind Office Supplies, EUR 1,248.60 gross, PO-8841. 12 chairs were received but 13 invoiced; supplier offers EUR 96.05 credit. No payment is made in this simulation.

### NN Step: Intake invoice
slug:: invoice-intake
step_type:: task
executor:: human
call:: admin-invoice-intake
next:: @invoice-resolve
Confirm this is the invoice to process. On return, use extracted facts and discrepancy.

### NN Step: Resolve discrepancy
slug:: invoice-resolve
step_type:: decision
executor:: human
next:: [credit → @invoice-check, correction → @invoice-check]
Choose credit note or request a corrected invoice; state the choice for the agent.

### NN Step: Reconcile invoice
slug:: invoice-check
step_type:: task
executor:: agent
call:: admin-invoice-reconcile
next:: @invoice-approval
Check the selected resolution and return the reconciled amount to this parent.

### NN Step: Review payment recommendation
slug:: invoice-approval
step_type:: decision
decision:: Is the payment recommendation ready, rejected, or returned for correction?
executor:: human
call:: admin-invoice-approval
next:: [ready → @invoice-close, reject → @invoice-close, return → @invoice-close]
Choose ready, reject, or return for correction. This simulation never transfers funds.

### NN Step: Close invoice
slug:: invoice-close
step_type:: task
executor:: agent
Note the chosen outcome; no funds are transferred.

