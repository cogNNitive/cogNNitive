---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology multi_target_back"
---

# NN Procedure

## NN Procedure: Multi Target With One Backward
slug:: topology-multi-target
short_name:: Multi target with one backward
category:: topology
summary:: A decision that lists three targets, one of them a step declared above it.
inputs_required:: Nothing
outputs_expected:: Nothing

The case that started the question: `next` is a list, and a member of the list can already
be defined higher in the document.

### NN Work: Start
slug:: multi-start
step_type:: task
executor:: human
condition:: outcome == restart
next:: @multi-choose
Where the run begins, and where the decision can send it back.

### NN Work: Load The Payload
slug:: multi-load
step_type:: task
executor:: engine
next:: @multi-choose
A second way into the decision.

### NN Work: Choose The Route
slug:: multi-choose
step_type:: decision
executor:: human
decision:: Forward, side branch, or start over?
next:: [@multi-forward, @multi-side, @multi-start]
Three targets, and `multi-start` is the first step: the third edge spans the document.

### NN Work: Forward
slug:: multi-forward
step_type:: task
executor:: agent
next:: @multi-end
The ordinary exit.

### NN Work: Side Branch
slug:: multi-side
step_type:: task
executor:: human
next:: @multi-end
The branch a healthy run never takes, so `off_path` has a subject.

### NN Work: End
slug:: multi-end
step_type:: task
executor:: agent
Where both forward paths rejoin.
