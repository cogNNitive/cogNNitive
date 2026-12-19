---
spec_version: "V_0-9-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "topology-mesh-running"
level: 3
parent_spec:
  name: "runs_V_0-8-0"
  url: "specs/bluepriNNts/runs/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-8-0"
title: "topology-mesh-running"
---

# NN index

* [[Procedure Run]]
  * [[Step Run]]

# NN Procedure Run

## NN Procedure Run: topology-mesh-running
slug:: topology-mesh-running
procedure:: kNNowledge/TestLab_topology_mesh_NN.md
def_rev:: V_0-4-0
params:: "{}"
seq:: 103
status:: open

# NN Step Run
## NN Step Run: Split Into Four
slug:: mesh-split
status:: done
attempt:: 1
next:: mesh-a

## NN Step Run: Track A
slug:: mesh-a
status:: active
attempt:: 1

## NN Step Run: Track B
slug:: mesh-b
status:: active
attempt:: 1

## NN Step Run: Track C
slug:: mesh-c
status:: done
attempt:: 1
next:: mesh-join-cd

## NN Step Run: Track D
slug:: mesh-d
status:: done
attempt:: 1
next:: mesh-join-cd

## NN Step Run: Join AB
slug:: mesh-join-ab
status:: pending
attempt:: 0

## NN Step Run: Join CD
slug:: mesh-join-cd
status:: waiting
attempt:: 1
waiting_on:: both human tracks confirmed

## NN Step Run: Final Join
slug:: mesh-final
status:: pending
attempt:: 0
