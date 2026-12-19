---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Scenario"
---

# NN Procedure

## NN Procedure: Fulfil Purchase Request
slug:: admin-fulfil-purchase
short_name:: Fulfil Purchase
category:: custom
summary:: Compare fictional quotes, capture human vendor choice and approval, and resume the parent.

Case **PR-2026-077**: 10 ergonomic keyboards, Berlin office, due 2027-01-15, ceiling EUR 1,500. KeyCo EUR 1,290/5 days; OfficeHub EUR 1,180/12 days; TypingWorks EUR 1,420/3 days. No order has been placed.

### NN Step: Compare quotes
slug:: purchase-compare
step_type:: task
executor:: agent
call:: admin-purchase-compare
next:: @purchase-select
Compare budget and delivery; recommend without selecting.

### NN Step: Select vendor
slug:: purchase-select
step_type:: decision
executor:: human
next:: [KeyCo → @purchase-draft, OfficeHub → @purchase-draft, TypingWorks → @purchase-draft]
output:: @supplier-decision
fills:: @supplier-decision.summary
Choose a vendor (the outcome) and write the reason in the summary. Simulation default: KeyCo meets deadline below the fastest quote.

### NN Step: Draft purchase
slug:: purchase-draft
step_type:: task
executor:: agent
call:: admin-purchase-draft
next:: @purchase-authorize
Draft from selected quote and return amount and delivery to the parent.

### NN Step: Authorize draft
slug:: purchase-authorize
step_type:: decision
decision:: Is the draft approved, rejected, or sent back for correction?
executor:: human
call:: admin-purchase-approval
next:: [approve → @purchase-close, reject → @purchase-close, correction → @purchase-close]
Choose approve, reject, or correction. No real order is placed.

### NN Step: Close purchase
slug:: purchase-close
step_type:: task
executor:: agent
Note the chosen outcome; no order is placed.

# NN Artifact

## NN Artifact: Supplier decision
slug:: supplier-decision
kind:: element
at:: TestLab_admin_cases_TestLab@supplier-decision
