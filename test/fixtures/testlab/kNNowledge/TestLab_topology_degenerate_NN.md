---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology degenerate"
---

# NN Procedure

## NN Procedure: Degenerate Steps
slug:: topology-degenerate
short_name:: Degenerate steps
category:: topology
summary:: Steps with no prose, no decision question, no executor and no artifacts.
inputs_required:: Nothing
outputs_expected:: Nothing

Every optional field is absent. A view that assumes a description, a decision or an executor
exists throws here instead of degrading.

### NN Work: Bare Task
slug:: bare-task
step_type:: task
condition:: outcome == repeat
next:: @bare-decision
A task with no `executor`. The spec defaults it to agent.

### NN Work: Bare Decision
slug:: bare-decision
step_type:: decision
executor:: human
condition:: outcome == back
next:: [@bare-task, @bare-exit]
A decision with no `decision::` question.

### NN Work: Bare Terminal
slug:: bare-terminal
step_type:: task
executor:: engine
condition:: outcome == loop
next:: @bare-decision
Closes a loop onto the step above it, with no prose anywhere.

### NN Work: Bare Exit
slug:: bare-exit
step_type:: task
executor:: agent
The branch that leaves the loop, so the gate has a guarded way out and is legal.


