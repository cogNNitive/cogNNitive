---
spec_version: "V_0-9-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "topology-multi-back"
level: 3
parent_spec:
  name: "executions"
  url: "specs/bluepriNNts/executions/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-7-0"
title: "topology-multi-back"
---

# NN index

* [[Procedure Execution]]
  * [[Step Run]]

# NN Procedure Execution

## NN Procedure Execution: topology-multi-back
slug:: topology-multi-back
procedure:: kNNowledge/TestLab_topology_multi_target_back_NN.md
def_rev:: V_0-4-0
params:: "{}"
seq:: 102
state:: completed

# NN Step Run
## NN Step Run: Start
slug:: multi-start
status:: done
attempt:: 1
next:: multi-choose

## NN Step Run: Load The Payload
slug:: multi-load
status:: pending
attempt:: 0

## NN Step Run: Choose The Route
slug:: multi-choose
status:: done
attempt:: 2
outcome:: restart
next:: multi-start

## NN Step Run: Forward
slug:: multi-forward
status:: pending
attempt:: 0

## NN Step Run: Side Branch
slug:: multi-side
status:: pending
attempt:: 0

## NN Step Run: End
slug:: multi-end
status:: pending
attempt:: 0

