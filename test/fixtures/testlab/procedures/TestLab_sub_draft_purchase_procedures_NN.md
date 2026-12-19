---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Draft Purchase
slug:: admin-purchase-draft
short_name:: Draft Purchase
category:: custom
summary:: Agent drafts selected quote and administrator reviews details.

### NN Step: Prepare draft
slug:: prepare-purchase-draft
step_type:: task
executor:: agent
next:: @review-purchase-draft
Draft only from selected quote with quantity, VAT total, and delivery.

### NN Step: Review draft
slug:: review-purchase-draft
step_type:: task
executor:: human
Confirm vendor, amount, quantity, and delivery; send corrections back.

