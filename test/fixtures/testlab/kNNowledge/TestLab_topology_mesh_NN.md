---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology mesh"
---

# NN Procedure

## NN Procedure: Deep Convergence Mesh
slug:: topology-mesh
short_name:: Deep convergence mesh
category:: topology
summary:: Four lanes that split, reconverge pairwise, and one join that loops back into its own input.
inputs_required:: Nothing
outputs_expected:: Nothing

Lane assignment is the risk: a naive "keep the first predecessor's lane" rule either
collapses two live branches onto one rail or drifts every branch inward.

### NN Work: Split Into Four
slug:: mesh-split
step_type:: decision
executor:: human
decision:: Which of the four tracks run?
next:: [@mesh-a, @mesh-b, @mesh-c, @mesh-d]
The widest split the view has to draw.

### NN Work: Track A
slug:: mesh-a
step_type:: task
executor:: engine
condition:: outcome == again
next:: @mesh-join-ab
First track, and the target `mesh-join-ab` returns to.

### NN Work: Track B
slug:: mesh-b
step_type:: task
executor:: engine
next:: @mesh-join-ab
Second track, converging with A.

### NN Work: Track C
slug:: mesh-c
step_type:: task
executor:: human
next:: @mesh-join-cd
Third track.

### NN Work: Track D
slug:: mesh-d
step_type:: task
executor:: human
next:: @mesh-join-cd
Fourth track, converging with C.

### NN Work: Join AB
slug:: mesh-join-ab
step_type:: decision
executor:: engine
decision:: Did both A and B finish?
next:: [@mesh-final, @mesh-a]
A join that can loop back into one of its own inputs.

### NN Work: Join CD
slug:: mesh-join-cd
step_type:: task
executor:: agent
next:: @mesh-final
The other convergence.

### NN Work: Final Join
slug:: mesh-final
step_type:: task
executor:: human
Everything meets here.
