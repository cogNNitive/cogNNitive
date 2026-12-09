---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology nested_call"
---

# NN Procedure

## NN Procedure: Nested Call
slug:: topology-nested-call
short_name:: Nested call
category:: topology
summary:: A step that calls a sibling procedure, so the tree has a relation that is not an edge.
inputs_required:: Nothing
outputs_expected:: Nothing

A called procedure is not walked by its caller: the run opens it separately. The tree must
show the relation without pretending the child's steps ran.

### NN Work: Prepare
slug:: nested-prepare
step_type:: task
executor:: human
next:: @nested-invoke
Set up what the child procedure needs.

### NN Work: Run The Child
slug:: nested-invoke
step_type:: task
executor:: agent
call:: TestLab_topology_cycle_retry_NN.md
next:: @nested-collect
This step hands off to another procedure document.

### NN Work: Collect
slug:: nested-collect
step_type:: task
executor:: human
Reads what the child produced.
