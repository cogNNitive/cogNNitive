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
output:: @invoice-facts
fills:: @invoice-facts.summary, @invoice-facts.long_description
Confirm the extraction: enter the supplier, amount and PO in the summary and the 12-versus-13 discrepancy in the long description, then return to the caller.

# NN Artifact

## NN Artifact: Invoice facts
slug:: invoice-facts
kind:: element
at:: TestLab_admin_cases_TestLab@invoice-facts
