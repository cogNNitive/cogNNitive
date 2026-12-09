---
spec_version: "V_0-9-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "topology-order-cancelled"
level: 3
parent_spec:
  name: "executions"
  url: "specs/bluepriNNts/executions/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-7-0"
title: "topology-order-cancelled"
---

# NN index

* [[Procedure Execution]]
  * [[Step Run]]

# NN Procedure Execution

## NN Procedure Execution: topology-order-cancelled
slug:: topology-order-cancelled
procedure:: kNNowledge/TestLab_topology_order_mismatch_NN.md
def_rev:: V_0-4-0
params:: "{}"
seq:: 104
state:: cancelled

# NN Step Run
## NN Step Run: Checklist Step
slug:: order-checklist
status:: done
attempt:: 1
next:: order-optional-scan

## NN Step Run: Optional Scan
slug:: order-optional-scan
status:: done
attempt:: 1
outcome:: skip
next:: order-finish

## NN Step Run: Finish Early
slug:: order-finish
status:: active
attempt:: 2

## NN Step Run: Collect
slug:: order-collect
status:: pending
attempt:: 0

## NN Step Run: Sign
slug:: order-sign
status:: pending
attempt:: 0

