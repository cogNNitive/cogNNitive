---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Administrative Subprocedures"
---

# NN Procedure

## NN Procedure: Collect Travel Evidence
slug:: admin-travel-evidence
short_name:: Collect Travel Evidence
category:: custom
summary:: Administrator states evidence availability and agent records it.

### NN Step: State folio status
slug:: state-folio
step_type:: task
executor:: human
next:: @record-folio-status
State unavailable or provide the folio; default is unavailable.

### NN Step: Record folio status
slug:: record-folio-status
step_type:: task
executor:: agent
Record missing evidence as pending; never fabricate a receipt.

