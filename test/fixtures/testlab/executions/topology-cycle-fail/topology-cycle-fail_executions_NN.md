---
spec_version: "V_0-9-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "topology-cycle-fail"
level: 3
parent_spec:
  name: "executions"
  url: "specs/bluepriNNts/executions/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-7-0"
title: "topology-cycle-fail"
---

# NN index

* [[Procedure Execution]]
  * [[Step Run]]

# NN Procedure Execution

## NN Procedure Execution: topology-cycle-fail
slug:: topology-cycle-fail
procedure:: kNNowledge/TestLab_topology_cycle_retry_NN.md
def_rev:: V_0-4-0
params:: "{}"
seq:: 101
state:: completed

# NN Step Run
## NN Step Run: Open The File
slug:: cycle-open
status:: done
attempt:: 1
next:: cycle-validate

## NN Step Run: Validate The File
slug:: cycle-validate
status:: done
attempt:: 3
outcome:: fail
next:: cycle-open

