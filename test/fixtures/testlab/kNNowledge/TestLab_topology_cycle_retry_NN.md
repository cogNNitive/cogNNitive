---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology cycle_retry"
---

# NN Procedure

## NN Procedure: Cycle With Retry
slug:: topology-cycle-retry
short_name:: Cycle with retry
category:: topology
summary:: A decision whose failure edge returns to an earlier task: the plainest back loop a procedure can declare.
inputs_required:: Nothing
outputs_expected:: Nothing

One decision, one cycle. This is the case a rail must draw as a line that comes back up.

### NN Work: Open The File
slug:: cycle-open
step_type:: task
executor:: engine
condition:: outcome == retry
next:: @cycle-validate
A benign first step, so the loop has somewhere earlier to return to. The condition is what
makes the loop legal: without it the engine reports CYCLE.

### NN Work: Validate The File
slug:: cycle-validate
step_type:: decision
executor:: engine
decision:: Does the file pass validation?
next:: [@cycle-publish, @cycle-open]
The failure edge points at an earlier step. `next` lists the forward and the backward
target together: a branch, not an error.

### NN Work: Publish
slug:: cycle-publish
step_type:: task
executor:: agent
next:: @cycle-report
The forward branch, so the gate has a normal exit.

### NN Work: Report
slug:: cycle-report
step_type:: task
executor:: agent
The end of the forward path.
