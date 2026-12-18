---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Intake Invoice"
---

# NN Procedure

## NN Procedure: Intake Invoice
slug:: admin-invoice-intake
short_name:: Intake Invoice
category:: custom
summary:: Agent extracts invoice data and administrator confirms it.

### NN Step: Extract invoice facts
slug:: extract-invoice
step_type:: task
executor:: agent
next:: @confirm-invoice
Extract supplier, dates, amount, PO, quantities, and bank suffix. Flag 12 received versus 13 billed.

### NN Step: Confirm invoice facts
slug:: confirm-invoice
step_type:: task
executor:: human
Confirm the extraction and return it to the caller.
